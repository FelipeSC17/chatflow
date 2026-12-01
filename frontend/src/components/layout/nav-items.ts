import { BarChart3, Bot, ClipboardList, Home, MessagesSquare, Package, Settings, type LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Só aparece para o perfil administrador. */
  adminOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Início', icon: Home },
  { href: '/pedidos', label: 'Pedidos', icon: ClipboardList },
  { href: '/conversas', label: 'Conversas', icon: MessagesSquare },
  { href: '/estoque', label: 'Estoque e faturamento', icon: Package },
  { href: '/chatbot', label: 'Chatbot', icon: Bot, adminOnly: true },
  { href: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { href: '/configuracoes', label: 'Configurações', icon: Settings, adminOnly: true },
];
