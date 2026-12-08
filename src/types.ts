export type Tag = string;
export type Status = "owned" | "wishlist" | "diy" | "own-design";
export const STATUSES: Status[] = ["owned", "own-design", "diy", "wishlist"];

export interface Module {
  id: string;
  name: string;
  brand: string;
  hp: number; // 0 = onbekend
  power: { p12: number; m12: number; p5?: number }; // mA
  status: Status;
  tags: Tag[];
  io: {
    audioIn: number; audioOut: number;
    cvIn: number; cvOut: number;
    gateIn: number; gateOut: number;
    stereo: boolean;
    lineLevelIn?: boolean;
  };
  firmware?: string;
  notes?: string;
}

export interface ChainStep { role: Tag; moduleId?: string; note?: string }
export interface Chain { id: string; name: string; steps: ChainStep[]; favorite: boolean }

export interface Case {
  id: string;
  name: string;
  hp: number; // per rij
  rows: number;
  power: { p12: number; m12: number };
  chainIds: string[];
  layout?: { moduleId: string; row: number; x: number }[];
}

export interface TagGroup { group: string; tags: Tag[] }

export interface Data { modules: Module[]; chains: Chain[]; cases: Case[]; tags: TagGroup[] }
export type Collection = keyof Data;
