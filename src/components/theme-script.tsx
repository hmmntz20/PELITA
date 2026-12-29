// src/components/theme-script.tsx

export function ThemeScript() {
  const code = `
    (function() {
      try {
        var saved = localStorage.getItem('pelita-theme');
        var isDark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
        var root = document.documentElement;
        if (isDark) {
          root.classList.add('dark');
          root.setAttribute('data-theme', 'dark');
        } else {
          root.classList.remove('dark');
          root.setAttribute('data-theme', 'light');
        }
      } catch (e) {}
    })();
  `;

  return (
    <script
      id="pelita-theme-script"
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
