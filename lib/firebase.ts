import {getApps,initializeApp} from 'firebase/app';
import {getAuth} from 'firebase/auth';
import {getFirestore} from 'firebase/firestore';
import {getFunctions} from 'firebase/functions';
import {initializeAppCheck,ReCaptchaV3Provider} from 'firebase/app-check';
export const configured=Boolean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
let appCheckReady=false;
export function services(){
 if(!configured)throw new Error('Firebase pendiente de configurar.');
 const app=getApps()[0]??initializeApp({apiKey:process.env.NEXT_PUBLIC_FIREBASE_API_KEY,authDomain:process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,projectId:process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,storageBucket:process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,messagingSenderId:process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID});
 if(typeof window!=='undefined'&&!appCheckReady&&process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY){initializeAppCheck(app,{provider:new ReCaptchaV3Provider(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY),isTokenAutoRefreshEnabled:true});appCheckReady=true;}
 return {auth:getAuth(app),db:getFirestore(app),functions:getFunctions(app,process.env.NEXT_PUBLIC_FUNCTIONS_REGION||'us-central1')};
}
