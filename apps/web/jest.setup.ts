import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'node:util';

// jsdom no trae TextEncoder/TextDecoder y React Router 7 los usa: se toman de Node.
Object.assign(globalThis, { TextEncoder, TextDecoder });
