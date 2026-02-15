
export type Role = 'user' | 'model';

export interface Message {
  role: Role;
  text: string;
  timestamp: Date;
  isAction?: boolean;
}

export interface DeviceAction {
  name: string;
  args: any;
  status: 'pending' | 'success' | 'error';
  result?: string;
}
