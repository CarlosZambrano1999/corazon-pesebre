'use client';
import { useEffect, useState } from 'react';
import { Heart, BookOpen, Utensils, Search, Music2, Pause, Plus, Minus, Menu, X, ShieldCheck } from 'lucide-react';
import { Brand } from '@/components/brand';
import { BookCover } from '@/components/cover';
import { BidModal } from '@/components/bid-modal';
import { useAuctions } from '@/lib/use-auctions';
import { Book, money } from '@/lib/types';
import './home.css';
const questions = [['¿Cómo participo en la subasta?', 'Elige un libro, pulsa “Concursar” y completa tu nombre, correo, identidad sin guiones, celular y oferta. No necesitas crear una cuenta. La oferta debe alcanzar el monto mínimo indicado.'], ['¿Tengo que registrarme cada vez?', 'No necesitas iniciar sesión. Vuelve a ingresar el mismo correo y la misma identidad: vincularemos tus pujas al mismo registro y actualizaremos tus datos de contacto. Por tu privacidad, no mostramos ni rellenamos datos personales a partir de una identidad.'], ['¿Cómo sé si gané un libro?', 'Al finalizar la subasta, la oferta más alta gana. El equipo se comunicará contigo por el correo o celular proporcionado para coordinar el pago y la entrega del libro.'], ['¿En qué se utilizarán los fondos?', 'Los fondos obtenidos de los libros se destinarán a preparar y regalar nacatamales a personas que los necesitan. Las cifras de ofertas representan compromisos de los participantes; el pago se coordina con el equipo al finalizar.']];
export default function Home() {
  const { books, loading, error, bid, demo } = useAuctions(); const [filter, setFilter] = useState('Todos'), [query, setQuery] = useState(''), [selected, setSelected] = useState<Book | null>(null), [music, setMusic] = useState(false), [menu, setMenu] = useState(false), [faq, setFaq] = useState<number | null>(0), [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, []);
  useEffect(() => {
  const iniciarMusica = () => {
    setMusic(true);
  };

  window.addEventListener("click", iniciarMusica, { once: true });

  return () => {
    window.removeEventListener("click", iniciarMusica);
  };
}, []);
  const active = books.filter(b => b.status !== 'draft'); const shown = active.filter(b => (filter === 'Todos' || b.category === filter) && `${b.title} ${b.author}`.toLowerCase().includes(query.toLowerCase()));
  function time(book: Book) { if (book.status === 'closed' || (now && book.endsAt <= now)) return 'Subasta finalizada'; if (!now) return 'Subasta abierta'; const h = Math.ceil((book.endsAt - now) / 3600000); return h > 24 ? `Cierra en ${Math.ceil(h / 24)} días` : `Cierra en ${h} h` }
  return <div className="home-page">
    <header className="minimal-header">
      <div className="container header-inner">
        <a className="catalog-brand" href="/">Corazón Pesebre</a>
        <nav className={menu ? 'nav open' : 'nav'} aria-label="Navegación principal">
          <a href="#libros" onClick={() => setMenu(false)}>Libros</a>
          <a href="#causa" onClick={() => setMenu(false)}>La causa</a>
          <a href="#como-funciona" onClick={() => setMenu(false)}>Cómo participar</a>
        </nav>
        <button className="icon-button menu-toggle" aria-label={menu ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
      </div>
    </header>
    <main>
      <section className="minimal-intro">
        <div className="container">
          <h1>Subasta de libros</h1>
          <p>Lo recaudado se destinará a preparar y regalar nacatamales a quienes más lo necesitan.</p>
        </div>
      </section>
      <section id="libros" className="minimal-catalog">
        <div className="container">
          <div className="catalog-title-row">
            <h2>Los libros</h2>
            {demo && <p className="preview-note">Vista previa · Libros y ofertas de ejemplo</p>}
          </div>
          <div className="catalog-tools">
            <div className="tabs" role="group" aria-label="Categorías">
              {['Todos', 'Fe y vida', 'Literatura', 'Crecimiento'].map(c => <button key={c} className={filter === c ? 'tab active' : 'tab'} aria-pressed={filter === c} onClick={() => setFilter(c)}>{c}</button>)}
            </div>
            <label className="search"><Search size={18} /><input aria-label="Buscar por libro o autor" value={query} onChange={e => setQuery(e.target.value)} placeholder="Título o autor" /></label>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {loading ? <div className="empty-state" role="status">Cargando libros…</div> : <div className="book-grid">
            {shown.map(book => {
              const closed = book.status === 'closed' || Boolean(now && book.endsAt <= now);
              return <article className="book-card" key={book.id}>
                <button className="book-visual" onClick={() => setSelected(book)} aria-label={'Ver reseña de ' + book.title}><BookCover book={book} minimal /></button>
                <div className="book-info">
                  <h3><button onClick={() => setSelected(book)}>{book.title}</button></h3>
                  <p className="book-author">{book.author}</p>
                  <div className="book-offer">
                    <div><small>{book.bidCount ? 'Oferta actual' : 'Oferta inicial'}</small><strong>{money(book.bidCount ? book.current : book.base)}</strong></div>
                    <button className="button bid-button" disabled={closed} onClick={() => setSelected(book)} aria-label={(closed ? 'Subasta finalizada: ' : 'Pujar por ') + book.title}>{closed ? 'Finalizada' : 'Concursar'}</button>
                  </div>
                  <p className="book-closing">{time(book)}</p>
                  {book.bidCount > 0 && book.leaderName && (
                    <p className="book-leader">
                      {closed ? 'Mejor oferta: ' : 'Va liderando: '}
                      <strong>{book.leaderName}</strong>
                    </p>
                  )}
                </div>
              </article>
            })}
          </div>}
          {!loading && !shown.length && !error && <div className="empty-state"><h3>{books.length ? 'No encontramos ese libro' : 'Pronto publicaremos los libros'}</h3><p>{books.length ? 'Prueba con otro título, autor o categoría.' : 'Estamos preparando la colección para la subasta.'}</p>{books.length > 0 && <button className="button secondary" onClick={() => { setFilter('Todos'); setQuery('') }}>Ver todos los libros</button>}</div>}
        </div>
      </section>
      <section id="como-funciona" className="steps section-pad"><div className="container"><div className="center-heading"><p className="eyebrow">ASÍ DE SENCILLO ES SUMARTE</p><h2>Tres pasos. Mucho corazón.</h2></div><div className="step-grid">{[{ icon: BookOpen, title: 'Encuentra tu libro', text: 'Explora la colección y descubre una historia que quieras llevar a casa.' }, { icon: Heart, title: 'Haz tu mejor puja', text: 'Completa tus datos y el monto. Sin cuentas ni contraseñas para participar.' }, { icon: Utensils, title: 'Comparte esperanza', text: 'Si ganas, coordinamos tu pago y entrega. Tu aporte se convierte en nacatamales.' }].map(({ icon: Icon, title, text }) => <div className="step" key={title}><span><Icon size={27} strokeWidth={1.5} /></span><h3>{title}</h3><p>{text}</p></div>)}</div></div></section>
      <section className="quote-section"><div className="container"><blockquote>“Si Jesucristo nació en un pesebre excavado en una roca, ¿por qué no habría de venir y vivir en nuestros corazones de piedra? Si Él nació en un establo, ¿por qué el establo de nuestras almas no habría de convertirse en una habitación para Él?”</blockquote><p className="quote-credit">CHARLES H. SPURGEON</p><div className="quote-line" /></div></section>
      <section id="causa" style={{ padding: '24px 0' }}>
  <div
    className="container"
    style={{
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: '14px 32px',
      padding: '24px',
      background: '#f0f7fc',
      border: '1px solid #dceaf5',
      borderRadius: '8px',
    }}
  >
    <h2
      style={{
        flex: '1 1 230px',
        margin: 0,
        color: '#2b5879',
        fontSize: '28px',
        lineHeight: 1.25,
        letterSpacing: '-0.5px',
      }}
    >
      Una mesa para compartir.
    </h2>

    <p
      style={{
        flex: '2 1 360px',
        minWidth: 0,
        margin: 0,
        color: '#526574',
        fontSize: '16px',
        lineHeight: 1.75,
      }}
    >
      Subastamos libros para preparar y regalar nacatamales
      a quienes más lo necesitan. Al participar, nos ayudas
      a compartir una comida hecha con cariño esta Navidad.
    </p>
  </div>
</section>
      <section className="faq section-pad"><div className="container faq-grid"><div><p className="eyebrow">ANTES DE ABRIR EL LIBRO</p><h2>Quizás te<br />preguntes…</h2><p>Todo lo que necesitas saber<br />para participar con confianza.</p></div><div className="faq-list">{questions.map(([q, a], i) => <div className="faq-item" key={q}><button onClick={() => setFaq(faq === i ? null : i)} aria-expanded={faq === i} aria-controls={`faq-${i}`}>{q}{faq === i ? <Minus size={18} /> : <Plus size={18} />}</button>{faq === i && <p id={`faq-${i}`}>{a}</p>}</div>)}</div></div></section>
      <section id="privacidad" className="privacy"><div className="container"><ShieldCheck size={23} /><div><h3>Tu confianza también importa.</h3><p>Usamos tu nombre, correo, identidad y celular únicamente para vincular tus pujas y gestionar la subasta, el pago y la entrega. No publicamos estos datos. Para consultar, corregir o solicitar su eliminación, comunícate con el equipo por el mismo medio con el que te contacte al cerrar la subasta. Mientras exista una puja activa, su eliminación debe coordinarse con el equipo.</p></div></div></section></main>
    <footer><div className="container footer-top"><Brand /><p>Historias que alimentan.<br />Corazones que comparten.</p><a href="/admin/">Administración</a></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} Corazón Pesebre</span><span>Hecho con fe, libros y mucho <Heart size={12} /></span><a href="#privacidad">Privacidad</a></div></footer>
    <div className="music-widget"><button onClick={() => setMusic(!music)} aria-label={music ? 'Pausar música' : 'Activar música de fondo'} aria-pressed={music}>{music ? <Pause size={17} /> : <Music2 size={17} />}<span>{music ? 'Música activada' : 'Un poco de Navidad'}</span><i className={music ? 'equalizer playing' : 'equalizer'}><b /><b /><b /></i></button>{music && <div className="youtube-player"><iframe width="240" height="135" src="https://www.youtube.com/embed/6GP11UPgiJM?autoplay=1&loop=1&playlist=6GP11UPgiJM" title="Música de fondo navideña" allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /><small>Si no inicia, pulsa reproducir en el video.</small></div>}</div>
    {selected && <BidModal book={books.find(b => b.id === selected.id) || selected} demo={demo} onClose={() => setSelected(null)} onBid={bid} />}
  </div>
}

