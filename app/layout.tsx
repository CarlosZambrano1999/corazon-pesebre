import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {title:'Corazón Pesebre · Historias que alimentan',description:'Un libro en tus manos. Un nacatamal en su mesa. Participa en nuestra subasta solidaria de libros.'};
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="es"><body>{children}</body></html>}
