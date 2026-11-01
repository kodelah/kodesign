import type { Config } from '../config/types';
import type { Layout } from '../layout/layout';
import type { EdgePath } from '../layout/edges';

export interface SnapshotInfo { available: boolean; hash?: string; error?: string; version: string }
export interface ViewerData { config: Config; layout: Layout; edges: EdgePath[]; snapshots: Record<string, SnapshotInfo> }
export type ViewerEvent = { type: 'config' | 'review' | 'snap' | 'error'; frame?: string; message?: string };
export type ReviewMutation =
  | { action: 'note'; frame: string; text: string; pin?: { x: number; y: number } }
  | { action: 'status'; frame: string; status: 'draft' | 'review' | 'approved' }
  | { action: 'reopen'; id: number };
