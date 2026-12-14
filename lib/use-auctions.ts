'use client';

import {useEffect, useRef, useState} from 'react';
import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import {signInAnonymously} from 'firebase/auth';

import {configured, services} from './firebase';
import {demoBooks} from './demo';
import {
  type Book,
  type BidInput,
  minimum,
  money,
} from './types';

function cleanBid(input: BidInput): BidInput {
  const name = input.name.trim().replace(/\s+/g, ' ');
  const email = input.email.trim().toLowerCase();
  const identity = input.identity.trim();
  const phone = input.phone.trim();
  const amount = input.amount;

  if (name.length < 3 || name.length > 100) {
    throw new Error('Revisa tu nombre.');
  }

  if (
    email.length > 180
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error('Ingresa un correo válido.');
  }

  if (!/^\d{13}$/.test(identity)) {
    throw new Error(
      'La identidad debe tener 13 dígitos sin guiones.',
    );
  }

  if (
    phone.length < 8
    || phone.length > 20
    || !/^[+0-9 ()-]+$/.test(phone)
    || phone.replace(/\D/g, '').length < 8
  ) {
    throw new Error('Ingresa un celular válido.');
  }

  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(input.bookId)) {
    throw new Error('Libro inválido.');
  }

  if (
    typeof amount !== 'number'
    || !Number.isFinite(amount)
    || amount < 1
    || amount > 1000000
    || Math.abs(
      amount * 100 - Math.round(amount * 100),
    ) >= 0.00001
  ) {
    throw new Error(
      'Ingresa un monto válido con hasta dos decimales.',
    );
  }

  return {
    ...input,
    name,
    email,
    identity,
    phone,
    amount: Math.round(amount * 100) / 100,
  };
}

async function hash(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      'Abre el portal mediante HTTPS o localhost.',
    );
  }

  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );

  return Array.from(
    new Uint8Array(bytes),
    byte => byte.toString(16).padStart(2, '0'),
  ).join('');
}

function checkOffer(book: Book, amount: number) {
  if (
    book.status !== 'active'
    || book.endsAt <= Date.now()
  ) {
    throw new Error(
      'Esta subasta ya no está abierta.',
    );
  }

  const required = minimum(book);

  if (amount < required) {
    throw new Error(
      'La oferta mínima ahora es '
      + money(required)
      + '.',
    );
  }
}

async function placeFirestoreBid(
  input: BidInput,
): Promise<void> {
  const bid = cleanBid(input);
  const {auth, db} = services();

  await auth.authStateReady();

  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }

  const uid = auth.currentUser?.uid;

  if (!uid) {
    throw new Error(
      'No pudimos iniciar tu participación. Inténtalo de nuevo.',
    );
  }

  const [bidderId, emailKey, identityKey] = await Promise.all([
    hash(bid.email + '|' + bid.identity),
    hash(bid.email),
    hash(bid.identity),
  ]);

  const bidId = await hash(
    bidderId + '|' + bid.bookId,
  );

  const bookRef = doc(db, 'books', bid.bookId);

  let observedCount = -1;

  const execute = () => runTransaction(
    db,
    async transaction => {
      // Solo se consulta la ficha pública.
      const snapshot = await transaction.get(bookRef);

      if (!snapshot.exists()) {
        throw new Error(
          'Este libro ya no está disponible.',
        );
      }

      const book = {
        ...snapshot.data(),
        id: snapshot.id,
      } as Book;

      checkOffer(book, bid.amount);

      observedCount = book.bidCount;

      const profile = {
        name: bid.name,
        email: bid.email,
        identity: bid.identity,
        phone: bid.phone,
        updatedAt: Date.now(),
      };

      // Las reglas conservan las asociaciones existentes.
      transaction.set(
        doc(db, 'emailKeys', emailKey),
        {bidderId},
      );

      transaction.set(
        doc(db, 'identityKeys', identityKey),
        {bidderId},
      );

      transaction.set(
        doc(db, 'bidders', bidderId),
        profile,
      );

      // Una oferta vigente por participante y libro.
      transaction.set(
        doc(db, 'bids', bidId),
        {
          ...profile,
          bookId: bid.bookId,
          bidderId,
          amount: bid.amount,
          sequence: book.bidCount + 1,
          authUid: uid,
          receivedAt: serverTimestamp(),
        },
      );

      transaction.set(
        doc(db, 'rateLimits', uid),
        {
          lastAt: serverTimestamp(),
          bidId,
          bookId: bid.bookId,
        },
      );

      transaction.update(bookRef, {
        current: bid.amount,
        bidCount: book.bidCount + 1,
        lastBidId: bidId,
        leaderName: bid.name,
        updatedAt: serverTimestamp(),
        });
    },
  );

  // Si otra oferta cambió el libro durante la operación,
  // vuelve a comprobarlo antes de reintentar.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await execute();
      return;
    } catch (caught) {
      const code = (
        caught as {code?: string}
      )?.code || '';

      if (
        code.includes('permission-denied')
        && attempt < 2
      ) {
        const fresh = await getDocFromServer(bookRef);

        if (!fresh.exists()) {
          throw new Error(
            'Este libro ya no está disponible.',
          );
        }

        const latest = {
          ...fresh.data(),
          id: fresh.id,
        } as Book;

        checkOffer(latest, bid.amount);

        if (latest.bidCount !== observedCount) {
          continue;
        }
      }

      throw caught;
    }
  }
}

function friendlyError(caught: unknown): Error {
  const value = caught as {
    code?: string;
    message?: string;
  };

  const code = value?.code || '';

  if (code.includes('permission-denied')) {
    return new Error(
      'No se pudo registrar la puja. '
      + 'Usa el mismo correo e identidad de tus pujas anteriores, '
      + 'revisa el monto mínimo y espera al menos 5 segundos '
      + 'entre pujas. Si continúa, contacta al equipo.',
    );
  }

  if (code.includes('operation-not-allowed')) {
    return new Error(
      'La participación anónima aún no está habilitada '
      + 'en Firebase Authentication.',
    );
  }

  if (
    code.includes('unavailable')
    || code.includes('network-request-failed')
  ) {
    return new Error(
      'Comprueba tu conexión e inténtalo de nuevo.',
    );
  }

  if (code.includes('resource-exhausted')) {
    return new Error(
      'El servicio alcanzó temporalmente su límite de uso. '
      + 'Inténtalo más tarde.',
    );
  }

  if (code.includes('aborted')) {
    return new Error(
      'Se recibieron otras ofertas al mismo tiempo. '
      + 'Revisa el monto e inténtalo de nuevo.',
    );
  }

  return new Error(
    value?.message || 'No pudimos guardar el cambio.',
  );
}

export function useAuctions() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const booksRef = useRef<Book[]>([]);
  const sending = useRef(false);

  useEffect(() => {
    if (!configured) {
      let saved: Book[] = demoBooks;

      try {
        const stored = JSON.parse(
          sessionStorage.getItem('cp-books') || 'null',
        );

        if (Array.isArray(stored)) {
          saved = stored;
        }
      } catch {
        // Mantiene los ejemplos si la sesión no está disponible.
      }

      booksRef.current = saved;
      setBooks(saved);
      setLoading(false);
      return;
    }

    try {
      return onSnapshot(
        collection(services().db, 'books'),
        snapshot => {
          const next = snapshot.docs.map(item => ({
            ...item.data(),
            id: item.id,
          } as Book));

          booksRef.current = next;
          setBooks(next);
          setError('');
          setLoading(false);
        },
        () => {
          setError(
            'No pudimos cargar los libros. '
            + 'Revisa tu conexión y las reglas de Firestore.',
          );

          setLoading(false);
        },
      );
    } catch {
      setError(
        'Revisa la configuración de Firebase en .env.local.',
      );

      setLoading(false);
    }
  }, []);

  function persistDemo(next: Book[]) {
    try {
      sessionStorage.setItem(
        'cp-books',
        JSON.stringify(next),
      );
    } catch {
      throw new Error(
        'No hay espacio en esta sesión de demostración. '
        + 'Usa una portada más pequeña.',
      );
    }

    booksRef.current = next;
    setBooks(next);
  }

  async function bid(
    input: BidInput,
  ): Promise<void> {
    if (sending.current) {
      throw new Error(
        'Tu puja anterior todavía se está procesando.',
      );
    }

    sending.current = true;

    try {
      const data = cleanBid(input);

      if (!configured) {
        const book = booksRef.current.find(
          item => item.id === data.bookId,
        );

        if (!book) {
          throw new Error('Libro no disponible.');
        }

        checkOffer(book, data.amount);

        persistDemo(
          booksRef.current.map(item => (
            item.id === book.id
              ? {
                  ...item,
                  current: data.amount,
                  bidCount: item.bidCount + 1,
                  leaderName: data.name,
                }
              : item
          )),
        );

        return;
      }

      await placeFirestoreBid(data);
    } catch (caught) {
      throw friendlyError(caught);
    } finally {
      sending.current = false;
    }
  }

  async function save(
    book: Book,
  ): Promise<void> {
    if (!configured) {
      const previous = booksRef.current.find(
        item => item.id === book.id,
      );

      if (
        previous?.bidCount
        && (
          book.base !== previous.base
          || book.status === 'draft'
        )
      ) {
        throw new Error(
          'Con pujas existentes, conserva la oferta inicial '
          + 'y utiliza Cerrar subasta.',
        );
      }

      persistDemo(
        previous
          ? booksRef.current.map(item => (
              item.id === book.id ? book : item
            ))
          : [...booksRef.current, book],
      );

      return;
    }

    try {
      const {db} = services();
      const target = doc(db, 'books', book.id);

      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(target);
        const old = snapshot.data();

        if (
          old
          && old.bidCount > 0
          && (
            book.base !== old.base
            || book.status === 'draft'
          )
        ) {
          throw new Error(
            'Con pujas existentes, conserva la oferta inicial '
            + 'y utiliza Cerrar subasta.',
          );
        }

        transaction.set(target, {
          title: book.title,
          author: book.author,
          review: book.review,
          category: book.category,
          condition: book.condition,
          cover: book.cover,
          theme: book.theme,
          base: book.base,
          increment: book.increment,
          endsAt: book.endsAt,
          status: book.status,
          current: old?.current ?? 0,
          bidCount: old?.bidCount ?? 0,
          updatedAt: serverTimestamp(),
          leaderName: old?.leaderName ?? '',
        lastBidId: old?.lastBidId ?? '',
        });
      });
    } catch (caught) {
      throw friendlyError(caught);
    }
  }

  return {
    books,
    loading,
    error,
    bid,
    save,
    demo: !configured,
  };
}