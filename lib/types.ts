export type Book = 
    { id: string; 
    title: string; 
    author: string; 
    review: string; 
    category: string; 
    condition: string; 
    cover: string; 
    theme: string; base: number; 
    increment: number; current: number; 
    bidCount: number; endsAt: number; 
    leaderName?: string;
    status: 'active' | 'closed' | 'draft' };
export type BidInput = { bookId: string; name: string; email: string; identity: string; phone: string; amount: number };
export type PrivateBid = BidInput & { id: string; bidderId?: string; updatedAt: number };
export const money = (n: number) => 'L ' + new Intl.NumberFormat('es-HN', { maximumFractionDigits: 2 }).format(n);
export const minimum = (book: Book) => book.bidCount ? Math.round((book.current + book.increment) * 100) / 100 : book.base;
