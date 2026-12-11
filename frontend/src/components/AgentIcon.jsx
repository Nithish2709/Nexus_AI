import { BookOpen, Bot, Code2, Eye, Sparkles } from 'lucide-react';

const ICON_MAP = {
  sparkles: Sparkles,
  code: Code2,
  'book-open': BookOpen,
  eye: Eye,
};

export function AgentIcon({ icon, className = 'w-4 h-4' }) {
  const Icon = ICON_MAP[icon] || Bot;
  return <Icon className={className} />;
}

export function getAgentAccentClass(accent) {
  switch (accent) {
    case 'indigo':
      return 'text-indigo-500 bg-indigo-500/10 border-indigo-500/25';
    case 'amber':
      return 'text-amber-500 bg-amber-500/10 border-amber-500/25';
    case 'emerald':
      return 'text-emerald-500 bg-emerald-500/10 border-emerald-500/25';
    case 'teal':
    default:
      return 'text-[#20808d] dark:text-[#2ba6b7] bg-[#20808d]/10 border-[#20808d]/25';
  }
}
