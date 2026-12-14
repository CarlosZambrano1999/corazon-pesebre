import {initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {parseBid,validateOffer,resolvePair,parseBook,hash,ValidationError} from './validation.mjs';
initializeApp();const db=getFirestore();
const options={region:'us-central1',enforceAppCheck:true,maxInstances:10};
function input(fn,data){try{return fn(data)}catch(e){if(e instanceof ValidationError)throw new HttpsError('invalid-argument',e.message);throw e}}
export const placeBid=onCall(options,async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','No pudimos iniciar la participación. Inténtalo de nuevo.');
 const bid=input(parseBid,request.data);const now=Date.now();
 const bidderId=hash(`${bid.email}\0${bid.identity}`),bidId=hash(`${bidderId}\0${bid.bookId}`);
 const bookRef=db.doc(`books/${bid.bookId}`),emailRef=db.doc(`emailKeys/${hash(bid.email)}`),identityRef=db.doc(`identityKeys/${hash(bid.identity)}`),bidderRef=db.doc(`bidders/${bidderId}`),bidRef=db.doc(`bids/${bidId}`);
 // UID and IP limits together prevent trivial anonymous-session rotation.
 const ipKey=hash(request.rawRequest.ip||request.auth.uid);
 const rateRefs=[db.doc(`rateLimits/u_${request.auth.uid}`),db.doc(`rateLimits/i_${ipKey}`)];
 try{await db.runTransaction(async tx=>{
 const snaps=await tx.getAll(bookRef,emailRef,identityRef,bidRef,...rateRefs);
 const [bookSnap,emailSnap,identitySnap,previous,...rates]=snaps;
 const book=bookSnap.data();validateOffer(book,bid.amount,now);
 resolvePair(emailSnap.data(),identitySnap.data(),bidderId);
 for(const rate of rates){const r=rate.data();if(r&&now-r.start<60000&&r.count>=10)throw new HttpsError('resource-exhausted','Espera un minuto antes de volver a pujar.');}
 // All reads precede writes; Firestore retries the transaction on competing bids.
 tx.set(emailRef,{bidderId});tx.set(identityRef,{bidderId});
 tx.set(bidderRef,{name:bid.name,email:bid.email,identity:bid.identity,phone:bid.phone,updatedAt:now},{merge:true});
 tx.set(bidRef,{...bid,bidderId,updatedAt:now,createdAt:previous.exists?previous.data().createdAt:now});
 tx.update(bookRef,{current:bid.amount,bidCount:(book.bidCount||0)+1});
 for(let i=0;i<rateRefs.length;i++){const r=rates[i].data();tx.set(rateRefs[i],{start:r&&now-r.start<60000?r.start:now,count:r&&now-r.start<60000?r.count+1:1,expiresAt:new Date(now+86400000)})}
 });}catch(e){if(e instanceof ValidationError)throw new HttpsError('failed-precondition',e.message);throw e}
 return {ok:true};
});
export const saveBook=onCall(options,async request=>{
 if(!request.auth?.token.admin)throw new HttpsError('permission-denied','Acceso solo para administración.');
 const {id,...book}=input(parseBook,request.data);const ref=db.doc(`books/${id}`);
 await db.runTransaction(async tx=>{const previous=await tx.get(ref);const old=previous.data();
 if(old?.bidCount>0&&book.base!==old.base)throw new HttpsError('failed-precondition','La oferta inicial se conserva cuando ya hay pujas.');
 if(old?.bidCount>0&&book.status==='draft')throw new HttpsError('failed-precondition','Un libro con pujas debe permanecer visible. Puedes cerrar su subasta.');
 tx.set(ref,{...book,current:old?.current||0,bidCount:old?.bidCount||0,updatedAt:Date.now()});});return {ok:true};
});
