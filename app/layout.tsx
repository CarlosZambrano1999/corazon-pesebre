import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {title:'Corazón Pesebre'
                                ,description:'Un libro en tus manos. Un nacatamal en tus manos.'};
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="es"><body>{children}</body></html>}
