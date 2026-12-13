import { randomUUID } from 'node:crypto';
export const id = () => randomUUID();
export const isFuture = (date) => new Date(date).getTime() > Date.now();
export function httpError(status, message) {
 const error = new Error(message); error.status = status; return error;
}
