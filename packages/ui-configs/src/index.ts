// SCADA System UI Configuration

export const theme = {
  colors: {
    primary: '#1e40af',
    secondary: '#475569',
    success: '#10b981',
    warning: '#f59e0b',
    error: '#ef4444',
    info: '#3b82f6',
    background: '#f8fafc',
    surface: '#ffffff',
    text: '#1e293b',
    textSecondary: '#64748b',
    border: '#e2e8f0',
  },
  typography: {
    fontFamily: 'Inter, sans-serif',
    fontSize: {
      xs: '0.75rem',
      sm: '0.875rem',
      base: '1rem',
      lg: '1.125rem',
      xl: '1.25rem',
      '2xl': '1.5rem',
    },
    fontWeight: {
      normal: 400,
      medium: 500,
      bold: 700,
    },
  },
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    '2xl': '3rem',
  },
  borderRadius: {
    sm: '0.25rem',
    md: '0.375rem',
    lg: '0.5rem',
    full: '9999px',
  },
  shadows: {
    sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
    md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
    lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
  },
};

export const chartConfig = {
  colors: [
    theme.colors.primary,
    theme.colors.success,
    theme.colors.warning,
    theme.colors.error,
    theme.colors.info,
  ],
  grid: {
    stroke: theme.colors.border,
  },
  axis: {
    stroke: theme.colors.border,
  },
};

export const alarmConfig = {
  severityColors: {
    low: theme.colors.warning,
    medium: theme.colors.warning,
    high: theme.colors.error,
    critical: theme.colors.error,
  },
  severityLabels: {
    low: 'Baixa',
    medium: 'Média',
    high: 'Alta',
    critical: 'Crítica',
  },
};

export const deviceStatusConfig = {
  statusColors: {
    online: theme.colors.success,
    offline: theme.colors.textSecondary,
    warning: theme.colors.warning,
    error: theme.colors.error,
  },
  statusLabels: {
    online: 'Online',
    offline: 'Offline',
    warning: 'Aviso',
    error: 'Erro',
  },
};

export default {
  theme,
  chartConfig,
  alarmConfig,
  deviceStatusConfig,
};