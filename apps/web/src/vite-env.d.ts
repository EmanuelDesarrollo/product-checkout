/// <reference types="vite/client" />

/** Variables que Vite expone al bundle (solo las que empiezan con VITE_). */
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_PAYMENT_PROVIDER_BASE_URL?: string;
  readonly VITE_PAYMENT_PROVIDER_PUBLIC_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
