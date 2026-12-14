import {initializeApp,applicationDefault} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
const email=process.argv[2];if(!email){console.error('Uso: node functions/scripts/set-admin.mjs correo@ejemplo.com');process.exit(1)}
initializeApp({credential:applicationDefault()});const user=await getAuth().getUserByEmail(email);await getAuth().setCustomUserClaims(user.uid,{...user.customClaims,admin:true});console.log('Permiso de administrador asignado. Vuelve a iniciar sesión.');
