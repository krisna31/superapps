/** @type {import('tailwindcss').Config} */
const withAlpha = (cssVar) => ({ opacityValue }) =>
  opacityValue !== undefined
    ? `color-mix(in srgb, var(${cssVar}) calc(${opacityValue} * 100%), transparent)`
    : `var(${cssVar})`;

export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: withAlpha('--bg-canvas'),
        subtle: withAlpha('--bg-subtle'),
        surface: withAlpha('--bg-surface'),
        elevated: withAlpha('--bg-elevated'),
        'on-accent': withAlpha('--text-on-accent'),
        ink: {
          DEFAULT: withAlpha('--text-primary'),
          secondary: withAlpha('--text-secondary'),
          muted: withAlpha('--text-muted'),
        },
        border: {
          subtle: withAlpha('--border-subtle'),
          DEFAULT: withAlpha('--border-default'),
          strong: withAlpha('--border-strong'),
        },
        accent: {
          DEFAULT: withAlpha('--accent-primary'),
          primary: withAlpha('--accent-primary'),
          hover: withAlpha('--accent-hover'),
          tint: withAlpha('--accent-tint'),
          secondary: withAlpha('--accent-secondary'),
          fg: withAlpha('--text-on-accent'),
        },
        signal: {
          DEFAULT: withAlpha('--accent-primary'),
          hover: withAlpha('--accent-hover'),
          tint: withAlpha('--accent-tint'),
          secondary: withAlpha('--accent-secondary'),
        },
        status: {
          success: withAlpha('--status-success'),
          warning: withAlpha('--status-warning'),
          danger: withAlpha('--status-danger'),
          info: withAlpha('--status-info'),
        },
        brand: {
          50: '#F2F2F7',
          100: '#E5E5EA',
          200: '#C6C6C8',
          500: withAlpha('--accent-primary'),
          600: withAlpha('--accent-hover'),
          700: '#0040A8',
        },
        dark: {
          bg: withAlpha('--bg-canvas'),
          card: withAlpha('--bg-surface'),
          cardHover: withAlpha('--bg-subtle'),
          border: withAlpha('--border-default'),
          muted: withAlpha('--text-muted'),
        }
      },
      borderRadius: {
        none: '0px',
        xs: 'var(--radius-xs, 4px)',
        sm: 'var(--radius-sm, 8px)',
        DEFAULT: 'var(--radius-md, 10px)',
        md: 'var(--radius-md, 10px)',
        lg: 'var(--radius-lg, 14px)',
        xl: 'var(--radius-xl, 20px)',
        '2xl': 'var(--radius-xl, 24px)',
        full: 'var(--radius-pill, 9999px)',
        pill: 'var(--radius-pill, 9999px)',
      },
      borderWidth: {
        3: '3px',
      },
      boxShadow: {
        none: 'none',
        sm: '0 1px 2px rgba(0, 0, 0, 0.04)',
        DEFAULT: '0 2px 8px rgba(0, 0, 0, 0.06)',
        md: '0 4px 12px rgba(0, 0, 0, 0.08)',
        lg: '0 12px 28px rgba(0, 0, 0, 0.12)',
        xl: '0 20px 40px rgba(0, 0, 0, 0.16)',
        '2xl': '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        'ios-sm': '0 1px 2px rgba(0, 0, 0, 0.04)',
        'ios-md': '0 4px 12px rgba(0, 0, 0, 0.08)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['var(--font-display)', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'Menlo', 'Monaco', 'monospace'],
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      animation: {
        'fade-in': 'fadeIn var(--duration-fast, 150ms) var(--ease-main, ease-out)',
      },
      transitionDuration: {
        fast: 'var(--duration-fast, 150ms)',
        interactive: 'var(--duration-interactive, 200ms)',
        panel: 'var(--duration-panel, 240ms)',
      },
      transitionTimingFunction: {
        DEFAULT: 'var(--ease-main, cubic-bezier(0.25, 0.1, 0.25, 1))',
        ios: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
      }
    },
  },
  plugins: [],
}
