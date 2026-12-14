import {createHash} from 'node:crypto';
export class ValidationError extends Error {}
const fail=(message)=>{throw new ValidationError(message)};
export const hash=(value)=>createHash('sha256').update(value).digest('hex');
const text=(v,min,max,label)=>{if(typeof v!=='string')fail(`Revisa ${label}.`);const value=v.trim();if(value.length<min||value.length>max)fail(`Revisa ${label}.`);return value};
export function parseBid(data){
 if(!data||typeof data!=='object')fail('Revisa los datos de tu puja.');
 const name=text(data.name,3,100,'tu nombre');const email=text(data.email,5,180,'tu correo').toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Ingresa un correo válido.');
 const identity=text(data.identity,13,13,'tu identidad');if(!/^\d{13}$/.test(identity))fail('Ingresa 13 dígitos de identidad sin guiones.');
 const phone=text(data.phone,8,20,'tu celular');if(!/^[+\d ()-]+$/.test(phone)||phone.replace(/\D/g,'').length<8)fail('Ingresa un celular válido.');
 const bookId=text(data.bookId,1,100,'el libro');if(!/^[a-zA-Z0-9_-]+$/.test(bookId))fail('Libro inválido.');
 const amount=data.amount;if(typeof amount!=='number'||!Number.isFinite(amount)||amount<=0||amount>1000000||Math.abs(amount*100-Math.round(amount*100))>0.00001)fail('Ingresa un monto válido con hasta dos decimales.');
 return {name,email,identity,phone,bookId,amount};
}
export function validateOffer(book,amount,now=Date.now()){
 if(!book||book.status!=='active'||!Number.isFinite(book.endsAt)||book.endsAt<=now)fail('Esta subasta ya no está abierta.');
 const min=book.bidCount?Math.round((book.current+book.increment)*100)/100:book.base;
 if(amount<min)fail(`La oferta cambió. El mínimo ahora es L ${min}.`);
}
export function resolvePair(emailMapping,identityMapping,bidderId){
 if((emailMapping&&emailMapping.bidderId!==bidderId)||(identityMapping&&identityMapping.bidderId!==bidderId))fail('No pudimos vincular estos datos. Usa el mismo correo e identidad de tus pujas anteriores o comunícate con el equipo.');
}
export function parseBook(data){
 if(!data||typeof data!=='object')fail('Libro inválido.');
 const id=text(data.id,1,100,'el libro');if(!/^[a-zA-Z0-9_-]+$/.test(id))fail('Libro inválido.');
 const title=text(data.title,1,120,'el título'),author=text(data.author,1,100,'el autor'),review=text(data.review,20,3000,'la reseña');
 if(!['Fe y vida','Literatura','Crecimiento'].includes(data.category))fail('Categoría inválida.');
 if(!['Nuevo','Como nuevo','Buen estado','Con detalles de uso'].includes(data.condition))fail('Estado del ejemplar inválido.');
 if(!['midnight','sky','cream','coral'].includes(data.theme))fail('Diseño inválido.');
 if(!['draft','active','closed'].includes(data.status))fail('Estado inválido.');
 for(const key of ['base','increment'])if(typeof data[key]!=='number'||!Number.isFinite(data[key])||data[key]<1||data[key]>(key==='base'?1000000:100000)||Math.abs(data[key]*100-Math.round(data[key]*100))>.00001)fail('Monto inicial o incremento inválido.');
 if(!Number.isFinite(data.endsAt)||(data.status==='active'&&data.endsAt<=Date.now()))fail('La fecha de cierre debe ser futura para publicar.');
 const cover=typeof data.cover==='string'?data.cover:'';if(cover&&!/^https:\/\/firebasestorage\.googleapis\.com\//.test(cover))fail('Sube la portada al almacenamiento de Firebase.');
 return {id,title,author,review,category:data.category,condition:data.condition,theme:data.theme,status:data.status,base:data.base,increment:data.increment,endsAt:data.endsAt,cover};
}
