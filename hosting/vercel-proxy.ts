import { ipAddress, next } from '@vercel/functions';
import adapter from './vercel-gate.cjs';

const handler = adapter.createHandler({ next, ipAddress });

export default handler;
