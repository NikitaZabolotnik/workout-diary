// src/theme/theme.ts
export const theme = {
  colors: {
    bg: "#F6F8FC",
    surface: "#dce1e5",
    card: "#fdfdff",
    border: "#E6EAF2",
    mutedBorder: "#E9EDF5",

    text: "#0F172A",
    subtext: "#64748B",
    muted: "#94A3B8",

    primary: "#2F5BFF", // как на макете
    primarySoft: "#E9EFFF",

    chipBg: "#F1F5F9",
    chipActiveBg: "#2F5BFF",
    chipActiveText: "#FFFFFF",

    danger: "#EF4444",
  },

  typography: {
    screenTitle: {
      fontSize: 32,
      fontWeight: "900" as const,
      color: "#0F172A",
      letterSpacing: -0.2,
    },

    // (опционально, но полезно для единообразия)
    blockTitle: {
      fontSize: 16,
      fontWeight: "800" as const,
      color: "#0F172A",
    },
    body: {
      fontSize: 14,
      fontWeight: "700" as const,
      color: "#64748B",
    },
  },

  radius: {
    xl: 18,
    lg: 14,
    md: 12,
    sm: 10,
    pill: 999,
  },

  spacing: (n: number) => n * 8,
} as const;
