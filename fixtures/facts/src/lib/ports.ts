export interface Port {
  size: number;
  read(): string;
  write?: (text: string) => void;
}
