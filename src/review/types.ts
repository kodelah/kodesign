export type Status = 'draft' | 'review' | 'approved';
export interface Reply { date: string; text: string }
export interface Note { id: number; open: boolean; pin?: { x: number; y: number }; text: string; replies: Reply[]; line: number }
export interface Screen { frame: string; name: string; status: Status; hash?: string; notes: Note[]; line: number }
export interface Review { screens: Screen[]; nextId: number }
