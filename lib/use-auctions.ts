'use client';
import {useEffect,useState} from 'react';
import {collection,onSnapshot} from 'firebase/firestore';
import {signInAnonymously} from 'firebase/auth';
import {httpsCallable} from 'firebase/functions';
import {configured,services} from './firebase';
import {demoBooks} from './demo';
import {Book,BidInput,minimum} from './types';
export function useAuctions(){
 const [books,setBooks]=useState<Book[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{if(!configured){try{setBooks(JSON.parse(sessionStorage.getItem('cp-books')||'null')||demoBooks)}catch{setBooks(demoBooks)}setLoading(false);return;}
 try{return onSnapshot(collection(services().db,'books'),s=>{setBooks(s.docs.map(d=>({id:d.id,...d.data()} as Book)));setLoading(false)},()=>{setError('No pudimos cargar los libros. Comprueba tu conexión e inténtalo de nuevo.');setLoading(false)})}catch{setError('Revisa la configuración de Firebase.');setLoading(false)}
 },[]);
 function persist(next:Book[]){try{sessionStorage.setItem('cp-books',JSON.stringify(next))}catch{throw new Error('No hay suficiente espacio en esta sesión de demostración. Usa una portada más pequeña.')}setBooks(next)}
 async function bid(input:BidInput){if(!configured){const book=books.find(b=>b.id===input.bookId);if(!book||book.status!=='active'||book.endsAt<=Date.now()||input.amount<minimum(book))throw new Error('La oferta cambió. Revisa el monto mínimo.');persist(books.map(b=>b.id===book.id?{...b,current:input.amount,bidCount:b.bidCount+1}:b));return;}
 const s=services();if(!s.auth.currentUser)await signInAnonymously(s.auth);await httpsCallable(s.functions,'placeBid')(input);
 }
 async function save(book:Book){if(!configured){persist(books.some(b=>b.id===book.id)?books.map(b=>b.id===book.id?book:b):[...books,book]);return;}
 await httpsCallable(services().functions,'saveBook')(book);}
 return {books,loading,error,bid,save,demo:!configured};
}
