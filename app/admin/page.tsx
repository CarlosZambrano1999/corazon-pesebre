'use client';

import { useEffect, useRef, useState } from 'react';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
    type User,
} from 'firebase/auth';
import {
    collection,
    doc,
    onSnapshot,
    runTransaction,
    serverTimestamp,
} from 'firebase/firestore';
import { Plus, LogOut, X } from 'lucide-react';

import { Brand } from '@/components/brand';
import { useAuctions } from '@/lib/use-auctions';
import { configured, services } from '@/lib/firebase';
import {
    type Book,
    type PrivateBid,
    money,
} from '@/lib/types';

type Contact = Pick<
    PrivateBid,
    'name' | 'email' | 'identity' | 'phone'
>;

function dateLabel(value: number) {
    return new Date(value).toLocaleString('es-HN', {
        timeZone: 'America/Tegucigalpa',
        dateStyle: 'short',
        timeStyle: 'short',
    });
}

async function compressCover(file: File): Promise<string> {
    if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    ) {
        throw new Error('Selecciona una imagen JPG, PNG o WebP.');
    }

    if (file.size > 5 * 1024 * 1024) {
        throw new Error(
            'La imagen original debe pesar como máximo 5 MB.',
        );
    }

    const url = URL.createObjectURL(file);

    try {
        const image = await new Promise<HTMLImageElement>(
            (resolve, reject) => {
                const img = new Image();

                img.onload = () => resolve(img);
                img.onerror = () => {
                    reject(new Error('No pudimos leer la imagen.'));
                };

                img.src = url;
            },
        );

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        if (!context) {
            throw new Error(
                'Tu navegador no pudo procesar la imagen.',
            );
        }

        const scale = Math.min(
            1,
            640 / Math.max(image.width, image.height),
        );

        for (let attempt = 0; attempt < 7; attempt++) {
            const factor = scale * Math.pow(0.85, attempt);

            canvas.width = Math.max(
                1,
                Math.round(image.width * factor),
            );

            canvas.height = Math.max(
                1,
                Math.round(image.height * factor),
            );

            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(
                image,
                0,
                0,
                canvas.width,
                canvas.height,
            );

            const result = canvas.toDataURL(
                'image/jpeg',
                Math.max(0.45, 0.82 - attempt * 0.06),
            );

            if (
                result.startsWith('data:image/jpeg;base64,')
                && result.length <= 160000
            ) {
                return result;
            }
        }

        throw new Error(
            'No pudimos reducir esta portada. Prueba con otra imagen.',
        );
    } finally {
        URL.revokeObjectURL(url);
    }
}

export default function Admin() {
    const {
        books,
        loading,
        error,
        demo,
        save: saveDemo,
    } = useAuctions();

    const [user, setUser] = useState<User | null>(null);
    const [checking, setChecking] = useState(configured);
    const [authorized, setAuthorized] = useState(false);

    const [authError, setAuthError] = useState('');
    const [dataError, setDataError] = useState('');
    const [busy, setBusy] = useState(false);

    const [editing, setEditing] = useState<Book | null>(null);
    const [toast, setToast] = useState('');

    const [bids, setBids] = useState<PrivateBid[]>([]);
    const [profiles, setProfiles] = useState<
        Record<string, Contact>
    >({});
    const [selectedBook, setSelectedBook] = useState('');

    useEffect(() => {
        if (!configured) return;

        let stopRole: (() => void) | undefined;
        let stopAuth: (() => void) | undefined;
        let generation = 0;

        try {
            const { auth, db } = services();

            stopAuth = onAuthStateChanged(
                auth,
                currentUser => {
                    const currentGeneration = ++generation;

                    stopRole?.();
                    stopRole = undefined;

                    setUser(currentUser);
                    setAuthorized(false);
                    setAuthError('');
                    setEditing(null);
                    setToast('');

                    if (!currentUser || currentUser.isAnonymous) {
                        setChecking(false);
                        return;
                    }

                    setChecking(true);

                    stopRole = onSnapshot(
                        doc(db, 'admins', currentUser.uid),
                        snapshot => {
                            if (currentGeneration !== generation) return;

                            const allowed = snapshot.exists()
                                && snapshot.data().enabled === true;

                            setAuthorized(allowed);

                            if (!allowed) setEditing(null);

                            setChecking(false);
                        },
                        () => {
                            if (currentGeneration !== generation) return;

                            setAuthorized(false);
                            setChecking(false);
                            setAuthError(
                                'No pudimos comprobar tu permiso. '
                                + 'Revisa las reglas y el documento admins de tu UID.',
                            );
                        },
                    );
                },
                () => {
                    setChecking(false);
                    setAuthorized(false);
                    setAuthError(
                        'No pudimos comprobar la sesión. Recarga la página.',
                    );
                },
            );
        } catch {
            setChecking(false);
            setAuthError(
                'Revisa la configuración de Firebase en .env.local.',
            );
        }

        return () => {
            generation++;
            stopRole?.();
            stopAuth?.();
        };
    }, []);

    useEffect(() => {
        if (!configured || !authorized) {
            setBids([]);
            setProfiles({});
            setDataError('');
            return;
        }

        const { db } = services();

        setDataError('');

        const stopBids = onSnapshot(
            collection(db, 'bids'),
            snapshot => {
                setBids(
                    snapshot.docs.map(item => ({
                        ...item.data(),
                        id: item.id,
                    } as PrivateBid)),
                );
            },
            () => {
                setBids([]);
                setDataError(
                    'No pudimos consultar las pujas. '
                    + 'Revisa tus permisos y las reglas.',
                );
            },
        );

        const stopProfiles = onSnapshot(
            collection(db, 'bidders'),
            snapshot => {
                const contacts: Record<string, Contact> = {};

                snapshot.docs.forEach(item => {
                    const value = item.data();

                    contacts[item.id] = {
                        name: value.name,
                        email: value.email,
                        identity: value.identity,
                        phone: value.phone,
                    };
                });

                setProfiles(contacts);
            },
            () => {
                setProfiles({});
                setDataError(
                    'No pudimos consultar los contactos de los participantes.',
                );
            },
        );

        return () => {
            stopBids();
            stopProfiles();
        };
    }, [authorized, user?.uid]);

    async function login(
        event: React.FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        const form = new FormData(event.currentTarget);

        setBusy(true);
        setAuthError('');

        try {
            await signInWithEmailAndPassword(
                services().auth,
                String(form.get('email')).trim(),
                String(form.get('password')),
            );
        } catch {
            setAuthError(
                'No se pudo iniciar sesión. Revisa tu correo y contraseña.',
            );
        } finally {
            setBusy(false);
        }
    }

    async function logout() {
        setAuthError('');

        try {
            await signOut(services().auth);
        } catch {
            setAuthError(
                'No pudimos cerrar la sesión. Inténtalo de nuevo.',
            );
        }
    }

    function newBook() {
        setToast('');

        setEditing({
            id: crypto.randomUUID(),
            title: '',
            author: '',
            review: '',
            category: 'Fe y vida',
            condition: 'Buen estado',
            cover: '',
            theme: 'midnight',
            base: 150,
            increment: 25,
            current: 0,
            bidCount: 0,
            endsAt: Date.now() + 7 * 86400000,
            status: 'draft',
        });
    }

    async function saveBook(book: Book) {
        if (demo) {
            await saveDemo(book);
        } else {
            if (!authorized) {
                throw new Error(
                    'Tu cuenta no tiene permiso de administración.',
                );
            }

            const {
                id,
                title,
                author,
                review,
                category,
                condition,
                cover,
                theme,
                base,
                increment,
                endsAt,
                status,
            } = book;

            const target = doc(services().db, 'books', id);

            await runTransaction(
                services().db,
                async transaction => {
                    const previous = await transaction.get(target);
                    const old = previous.data();

                    const current = old?.current ?? 0;
                    const bidCount = old?.bidCount ?? 0;
                    const leadingBid = bids.find(
                        bid => bid.bookId === id && bid.amount === current,
                    );

                    if (bidCount > 0 && base !== old?.base) {
                        throw new Error(
                            'La oferta inicial no se puede cambiar '
                            + 'cuando ya hay pujas.',
                        );
                    }

                    if (bidCount > 0 && status === 'draft') {
                        throw new Error(
                            'Un libro con pujas no puede ocultarse. '
                            + 'Puedes cerrar su subasta.',
                        );
                    }

                    transaction.set(target, {
                        title,
                        author,
                        review,
                        category,
                        condition,
                        cover,
                        theme,
                        base,
                        increment,
                        endsAt,
                        status,
                        current,
                        bidCount,
                        updatedAt: serverTimestamp(),
                        leaderName:
                            leadingBid?.name.trim()
                            || old?.leaderName
                            || '',

                        lastBidId:
                            leadingBid?.id
                            || old?.lastBidId
                            || '',
                    });
                },
            );
        }

        setEditing(null);
        setToast(
            demo
                ? 'Libro guardado en esta sesión de demostración.'
                : 'Libro guardado en Firestore.',
        );
    }

    const visibleBids = bids
        .map(bid => ({
            ...bid,
            ...profiles[bid.bidderId || ''],
        }))
        .filter(bid => (
            !selectedBook || bid.bookId === selectedBook
        ))
        .sort((a, b) => b.amount - a.amount);

    return (
        <div className="admin-body">
            <header className="admin-header">
                <div className="container">
                    <Brand />

                    <div>
                        <a href="/">Ver portal</a>

                        {user && !user.isAnonymous && (
                            <button onClick={logout}>
                                <LogOut size={15} /> Salir
                            </button>
                        )}
                    </div>
                </div>
            </header>

            <main className="container admin-main">
                {checking ? (
                    <div className="empty-state" role="status">
                        Comprobando acceso…
                    </div>
                ) : !demo && !authorized ? (
                    <div className="admin-login">
                        <h1>Administración</h1>

                        <p>
                            Ingresa con la cuenta cuyo UID agregaste
                            a la colección admins.
                        </p>

                        {user && !user.isAnonymous && !authError && (
                            <p className="notice">
                                Esta cuenta no tiene un documento admins
                                con enabled en true.
                            </p>
                        )}

                        <form onSubmit={login}>
                            <label>
                                Correo electrónico
                                <input
                                    name="email"
                                    type="email"
                                    autoComplete="username"
                                    required
                                />
                            </label>

                            <label>
                                Contraseña
                                <input
                                    name="password"
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                />
                            </label>

                            {authError && (
                                <p className="error" role="alert">
                                    {authError}
                                </p>
                            )}

                            <button
                                className="button primary full"
                                disabled={busy}
                            >
                                {busy ? 'Ingresando…' : 'Iniciar sesión'}
                            </button>
                        </form>
                    </div>
                ) : (
                    <>
                        <div className="admin-title">
                            <div>
                                <h1>Libros de la subasta</h1>
                                <p>
                                    Administra las fichas, las portadas
                                    y las fechas de cierre.
                                </p>
                            </div>

                            <button
                                className="button primary"
                                onClick={newBook}
                            >
                                <Plus size={18} /> Agregar libro
                            </button>
                        </div>

                        {demo && (
                            <p className="notice">
                                Modo de demostración. Revisa .env.local
                                para conectar tu proyecto real.
                            </p>
                        )}

                        {(error || dataError || authError) && (
                            <p className="error" role="alert">
                                {error || dataError || authError}
                            </p>
                        )}

                        {toast && (
                            <p className="admin-toast" role="status">
                                {toast}
                            </p>
                        )}

                        <div className="admin-metrics">
                            <div>
                                <strong>{books.length}</strong>
                                <span>Libros</span>
                            </div>

                            <div>
                                <strong>
                                    {books.reduce(
                                        (total, book) => total + book.bidCount,
                                        0,
                                    )}
                                </strong>
                                <span>Pujas aceptadas</span>
                            </div>

                            <div>
                                <strong>
                                    {money(
                                        books.reduce(
                                            (total, book) => total
                                                + (book.bidCount ? book.current : 0),
                                            0,
                                        ),
                                    )}
                                </strong>
                                <span>En ofertas, no en pagos</span>
                            </div>
                        </div>

                        <div className="admin-table">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Libro</th>
                                        <th>Estado</th>
                                        <th>Oferta</th>
                                        <th>Cierre</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {books.map(book => (
                                        <tr key={book.id}>
                                            <td>
                                                <b>{book.title}</b>
                                                <br />
                                                <small>{book.author}</small>
                                            </td>

                                            <td>
                                                <span className="status-badge">
                                                    {book.status === 'draft'
                                                        ? 'Borrador'
                                                        : book.status === 'closed'
                                                            || book.endsAt <= Date.now()
                                                            ? 'Finalizada'
                                                            : 'Activa'}
                                                </span>
                                            </td>

                                            <td>
                                                {money(
                                                    book.bidCount
                                                        ? book.current
                                                        : book.base,
                                                )}
                                            </td>

                                            <td>{dateLabel(book.endsAt)}</td>

                                            <td>
                                                <button
                                                    onClick={() => {
                                                        setToast('');
                                                        setEditing(book);
                                                    }}
                                                >
                                                    Editar
                                                </button>

                                                <button
                                                    onClick={() => {
                                                        setSelectedBook(book.id);

                                                        document
                                                            .getElementById('admin-bids')
                                                            ?.scrollIntoView({
                                                                behavior: 'smooth',
                                                            });
                                                    }}
                                                >
                                                    Ver pujas
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {!books.length && (
                                <div className="admin-empty">
                                    {loading
                                        ? 'Cargando libros…'
                                        : 'Todavía no hay libros. Agrega el primero.'}
                                </div>
                            )}
                        </div>

                        <h2
                            className="admin-section-heading"
                            id="admin-bids"
                        >
                            Pujas y participantes
                        </h2>

                        <label
                            style={{
                                display: 'block',
                                marginBottom: 16,
                                fontSize: 14,
                            }}
                        >
                            Filtrar por libro

                            <select
                                aria-label="Filtrar pujas por libro"
                                value={selectedBook}
                                onChange={event => {
                                    setSelectedBook(event.target.value);
                                }}
                                style={{
                                    display: 'block',
                                    marginTop: 8,
                                    padding: 10,
                                    maxWidth: '100%',
                                }}
                            >
                                <option value="">Todos los libros</option>

                                {books.map(book => (
                                    <option key={book.id} value={book.id}>
                                        {book.title}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <div className="admin-table">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Participante</th>
                                        <th>Libro</th>
                                        <th>Oferta</th>
                                        <th>Actualización</th>
                                        <th>Resultado</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {visibleBids.map(bid => {
                                        const book = books.find(
                                            item => item.id === bid.bookId,
                                        );

                                        const leading = Boolean(
                                            book && book.current === bid.amount,
                                        );

                                        const closed = Boolean(
                                            book
                                            && (
                                                book.status === 'closed'
                                                || book.endsAt <= Date.now()
                                            ),
                                        );

                                        return (
                                            <tr key={bid.id}>
                                                <td className="bidder-cell">
                                                    <b>{bid.name}</b>
                                                    <span>{bid.email}</span>
                                                    <span>
                                                        Identidad: {bid.identity}
                                                    </span>
                                                    <span>Celular: {bid.phone}</span>
                                                </td>

                                                <td>{book?.title || 'Libro'}</td>
                                                <td>{money(bid.amount)}</td>
                                                <td>{dateLabel(bid.updatedAt)}</td>

                                                <td>
                                                    {leading
                                                        ? closed
                                                            ? 'Ganadora'
                                                            : 'Va ganando'
                                                        : 'Superada'}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>

                            {!visibleBids.length && (
                                <div className="admin-empty">
                                    Todavía no hay pujas para mostrar.
                                </div>
                            )}
                        </div>

                        <p
                            className="form-note"
                            style={{ marginTop: 18 }}
                        >
                            Los horarios se muestran en hora de Honduras.
                            Las cifras representan ofertas; el pago y la
                            entrega se coordinan con la persona ganadora.
                        </p>
                    </>
                )}

                {editing && (demo || authorized) && (
                    <BookEditor
                        key={editing.id}
                        book={editing}
                        onSave={saveBook}
                        onClose={() => setEditing(null)}
                    />
                )}
            </main>
        </div>
    );
}

function BookEditor({
    book,
    onSave,
    onClose,
}: {
    book: Book;
    onSave: (book: Book) => Promise<void>;
    onClose: () => void;
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const dialog = useRef<HTMLDivElement>(null);
    const busyRef = useRef(false);
    const closeRef = useRef(onClose);

    busyRef.current = busy;
    closeRef.current = onClose;

    useEffect(() => {
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

        const overflow = document.body.style.overflow;

        document.body.style.overflow = 'hidden';

        dialog.current
            ?.querySelector<HTMLButtonElement>('button')
            ?.focus();

        function key(event: KeyboardEvent) {
            if (
                event.key === 'Escape'
                && !busyRef.current
            ) {
                closeRef.current();
            }

            if (event.key !== 'Tab') return;

            const items = dialog.current
                ?.querySelectorAll<HTMLElement>(
                    'button:not(:disabled),'
                    + 'input:not(:disabled),'
                    + 'select:not(:disabled),'
                    + 'textarea:not(:disabled)',
                );

            if (!items?.length) return;

            const first = items[0];
            const last = items[items.length - 1];

            if (
                event.shiftKey
                && document.activeElement === first
            ) {
                event.preventDefault();
                last.focus();
            } else if (
                !event.shiftKey
                && document.activeElement === last
            ) {
                event.preventDefault();
                first.focus();
            }
        }

        document.addEventListener('keydown', key);

        return () => {
            document.body.style.overflow = overflow;
            document.removeEventListener('keydown', key);
            previous?.focus();
        };
    }, []);

    async function submit(
        event: React.FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        const form = new FormData(event.currentTarget);

        setBusy(true);
        setError('');

        try {
            const file = form.get('file');

            const cover = file instanceof File && file.size > 0
                ? await compressCover(file)
                : book.cover;

            const base = Number(form.get('base'));
            const increment = Number(form.get('increment'));

            const amounts = [
                ['Oferta inicial', base, 1000000],
                ['Incremento', increment, 100000],
            ] as const;

            for (const [label, value, maximum] of amounts) {
                if (
                    !Number.isFinite(value)
                    || value < 1
                    || value > maximum
                    || Math.abs(
                        value * 100 - Math.round(value * 100),
                    ) > 0.00001
                ) {
                    throw new Error(
                        label
                        + ': ingresa un monto válido con hasta dos decimales.',
                    );
                }
            }

            const status = String(
                form.get('status'),
            ) as Book['status'];

            const endsAt = new Date(
                String(form.get('endsAt')) + '-06:00',
            ).getTime();

            if (!Number.isFinite(endsAt)) {
                throw new Error(
                    'Ingresa una fecha de cierre válida.',
                );
            }

            if (
                status === 'active'
                && endsAt <= Date.now()
            ) {
                throw new Error(
                    'Para publicar, el cierre debe ser futuro.',
                );
            }

            await onSave({
                ...book,
                title: String(form.get('title')).trim(),
                author: String(form.get('author')).trim(),
                review: String(form.get('review')).trim(),
                category: String(form.get('category')),
                condition: String(form.get('condition')),
                theme: String(form.get('theme')),
                cover,
                base,
                increment,
                endsAt,
                status,
            });
        } catch (caught) {
            const value = caught as {
                code?: string;
                message?: string;
            };

            setError(
                value.code === 'permission-denied'
                    || value.code === 'firestore/permission-denied'
                    ? 'Firestore rechazó el cambio. Comprueba tu permiso '
                    + 'y que publicaste las reglas nuevas.'
                    : value.message || 'No pudimos guardar el libro.',
            );
        } finally {
            setBusy(false);
        }
    }

    const localDate = new Date(
        book.endsAt - 6 * 3600000,
    ).toISOString().slice(0, 16);

    return (
        <div className="modal-backdrop">
            <div
                className="bid-modal admin-dialog"
                ref={dialog}
                role="dialog"
                aria-modal="true"
                aria-labelledby="editor-title"
            >
                <button
                    className="icon-button modal-close"
                    aria-label="Cerrar editor"
                    disabled={busy}
                    onClick={onClose}
                >
                    <X />
                </button>

                <h2 id="editor-title">
                    {book.title ? 'Editar libro' : 'Agregar libro'}
                </h2>

                <form onSubmit={submit}>
                    <fieldset
                        disabled={busy}
                        style={{
                            border: 0,
                            margin: 0,
                            padding: 0,
                        }}
                    >
                        <div className="form-grid">
                            <label>
                                Título
                                <input
                                    name="title"
                                    required
                                    maxLength={120}
                                    defaultValue={book.title}
                                />
                            </label>

                            <label>
                                Autor
                                <input
                                    name="author"
                                    required
                                    maxLength={100}
                                    defaultValue={book.author}
                                />
                            </label>
                        </div>

                        <label>
                            Reseña
                            <textarea
                                name="review"
                                required
                                minLength={20}
                                maxLength={3000}
                                defaultValue={book.review}
                            />
                        </label>

                        <div className="form-grid">
                            <label>
                                Categoría
                                <select
                                    name="category"
                                    defaultValue={book.category}
                                >
                                    <option>Fe y vida</option>
                                    <option>Literatura</option>
                                    <option>Crecimiento</option>
                                </select>
                            </label>

                            <label>
                                Estado del ejemplar
                                <select
                                    name="condition"
                                    defaultValue={book.condition}
                                >
                                    <option>Nuevo</option>
                                    <option>Como nuevo</option>
                                    <option>Buen estado</option>
                                    <option>Con detalles de uso</option>
                                </select>
                            </label>
                        </div>

                        <label className="file-label">
                            Portada: JPG, PNG o WebP, hasta 5 MB

                            <input
                                name="file"
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                            />

                            <small>
                                Se reducirá automáticamente para guardarla
                                en Firestore.
                                {book.cover
                                    ? ' Ya hay una portada; selecciona otra para reemplazarla.'
                                    : ''}
                            </small>
                        </label>

                        <div className="form-grid">
                            <label>
                                Diseño alternativo
                                <select
                                    name="theme"
                                    defaultValue={book.theme}
                                >
                                    <option value="midnight">
                                        Azul profundo
                                    </option>
                                    <option value="sky">Azul cielo</option>
                                    <option value="cream">Marfil</option>
                                    <option value="coral">Terracota</option>
                                </select>
                            </label>

                            <label>
                                Publicación
                                <select
                                    name="status"
                                    defaultValue={book.status}
                                >
                                    <option
                                        value="draft"
                                        disabled={book.bidCount > 0}
                                    >
                                        Borrador
                                    </option>
                                    <option value="active">
                                        Publicar subasta
                                    </option>
                                    <option value="closed">
                                        Cerrar subasta
                                    </option>
                                </select>
                            </label>
                        </div>

                        <div className="form-grid">
                            <label>
                                Oferta inicial (L)
                                <input
                                    name="base"
                                    type="number"
                                    min="1"
                                    max="1000000"
                                    step="0.01"
                                    required
                                    readOnly={book.bidCount > 0}
                                    defaultValue={book.base}
                                />
                            </label>

                            <label>
                                Incremento mínimo (L)
                                <input
                                    name="increment"
                                    type="number"
                                    min="1"
                                    max="100000"
                                    step="0.01"
                                    required
                                    defaultValue={book.increment}
                                />
                            </label>
                        </div>

                        <label>
                            Cierre en hora de Honduras (UTC−6)
                            <input
                                name="endsAt"
                                type="datetime-local"
                                required
                                defaultValue={localDate}
                            />
                        </label>

                        {book.bidCount > 0 && (
                            <p className="notice">
                                La oferta inicial y los montos ya recibidos
                                se conservan. Para detener la subasta,
                                selecciona Cerrar subasta.
                            </p>
                        )}

                        {error && (
                            <p className="error" role="alert">
                                {error}
                            </p>
                        )}

                        <div className="modal-actions">
                            <button
                                type="button"
                                className="button secondary"
                                onClick={onClose}
                            >
                                Cancelar
                            </button>

                            <button className="button primary">
                                {busy ? 'Guardando…' : 'Guardar libro'}
                            </button>
                        </div>
                    </fieldset>
                </form>
            </div>
        </div>
    );
}