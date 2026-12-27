// expo-crypto giả cho test chạy bằng Node.
import { randomUUID as nodeUUID } from 'node:crypto';
export const randomUUID = (): string => nodeUUID();
