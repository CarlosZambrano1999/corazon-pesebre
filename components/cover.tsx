import {Book} from '@/lib/types';
export function BookCover({book,hero=false}:{book:Book;hero?:boolean}){return <div className={`book-object ${book.theme} ${hero?'hero-book':''}`} aria-label={`Portada de ${book.title}`}>
{book.cover?<img src={book.cover} alt={`Portada de ${book.title}`}/>:<div className="cover-design"><span className="cover-author">{book.author}</span><div className="cover-ornament">✦</div><strong>{book.title}</strong><div className="cover-drawing"><span>✧</span><i/><span>✦</span></div><small>UNA HISTORIA PARA COMPARTIR</small></div>}
</div>}
