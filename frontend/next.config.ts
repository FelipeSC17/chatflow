import path from 'node:path';
import type { NextConfig } from 'next';

const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3400').replace(/\/+$/, '');
const isDev = process.env.NODE_ENV !== 'production';

/**
 * Política de conteúdo: a página só carrega código e estilos do próprio painel e só
 * conversa com a API configurada (e o tempo real dela). Em desenvolvimento o Next precisa de 'unsafe-eval'.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${apiUrl}`,
  "font-src 'self' data:",
  `connect-src 'self' ${apiUrl} ${apiUrl.replace(/^http/, 'ws')}${isDev ? ' ws:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const nextConfig: NextConfig = {
  // A raiz do projeto Next é a pasta frontend (evita o aviso de "multiple lockfiles").
  outputFileTracingRoot: path.resolve(__dirname),
  reactStrictMode: true,
  // Permite rodar uma segunda cópia do painel (ex.: testes) sem conflitar com a pasta .next principal.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  poweredByHeader: false,
  // Produção: gera um servidor enxuto (pasta .next/standalone) para a imagem Docker.
  output: 'standalone',
  // O indicador de dev do Next fica à direita para não cobrir o botão da sidebar.
  devIndicators: { position: 'bottom-right' },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
