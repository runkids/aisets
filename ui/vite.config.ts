import path from "path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const vendorChunkGroups: Record<string, string[]> = {
  "vendor-react": ["react", "react-dom", "scheduler"],
  "vendor-router": ["react-router", "react-router-dom"],
  "vendor-query": ["@tanstack/react-query", "@tanstack/react-virtual"],
  "vendor-radix": ["radix-ui", "@radix-ui/react-tooltip"],
  "vendor-i18n": [
    "i18next",
    "i18next-browser-languagedetector",
    "react-i18next",
  ],
  "vendor-icons": ["lucide-react"],
  "vendor-ui": ["class-variance-authority", "clsx", "tailwind-merge"],
  "vendor-editor": [
    "@tiptap/core",
    "@tiptap/extension-placeholder",
    "@tiptap/pm",
    "@tiptap/react",
    "@tiptap/starter-kit",
    "prosemirror-changeset",
    "prosemirror-commands",
    "prosemirror-dropcursor",
    "prosemirror-gapcursor",
    "prosemirror-history",
    "prosemirror-keymap",
    "prosemirror-model",
    "prosemirror-schema-list",
    "prosemirror-state",
    "prosemirror-tables",
    "prosemirror-transform",
    "prosemirror-view",
  ],
};

const localeChunkNames: Record<string, string> = {
  "en.json": "locale-en",
  "zh-TW.json": "locale-zh-tw",
  "zh-CN.json": "locale-zh-cn",
  "ja.json": "locale-ja",
  "ko.json": "locale-ko",
};

const appChunkGroups: Record<string, string[]> = {
  "app-shell": [
    "/src/app/",
    "/src/components/shared/AppTopbar.tsx",
    "/src/components/shared/CommandPalette.tsx",
    "/src/features/command-palette/",
    "/src/components/shared/NavSidebar.tsx",
    "/src/components/shared/ScrollToTop.tsx",
  ],
  "app-data": [
    "/src/api/",
    "/src/api.ts",
    "/src/activity/",
    "/src/appScope.ts",
    "/src/customAssetFilters.ts",
    "/src/imageBackground.ts",
    "/src/ocrSearch.ts",
    "/src/ocrStatus.ts",
    "/src/projectScanIntent.ts",
    "/src/queries/",
    "/src/queries.ts",
    "/src/tagsQueries.ts",
    "/src/types/",
    "/src/types.ts",
    "/src/ui/",
    "/src/ui.ts",
    "/src/useDebouncedValue.ts",
  ],
  "app-i18n": ["/src/i18n/index.ts", "/src/i18n/languageOptions.ts"],
  "app-ui": ["/src/components/ui/"],
  "feature-workspace": [
    "/src/components/browse/",
    "/src/features/browse/",
    "/src/components/drawer/",
    "/src/features/drawer/",
    "/src/components/duplicates/",
    "/src/features/duplicates/",
    "/src/components/lint/",
    "/src/features/lint/",
    "/src/components/optimize/",
    "/src/features/optimize/",
    "/src/components/project/",
    "/src/components/prompts/",
    "/src/components/settings/",
    "/src/features/settings/",
    "/src/components/tags/",
    "/src/features/tags/",
    "/src/features/image-tools/",
  ],
  "feature-history": ["/src/scanHistory.ts"],
  "feature-semantic-search": ["/src/features/semantic-search/"],
  "feature-scan": ["/src/components/scan/", "/src/features/scan/"],
  "feature-dashboard": ["/src/components/dashboard/"],
};

function normalizeModuleId(id: string): string {
  return id.replaceAll("\\", "/");
}

function localeChunkFromModuleId(id: string): string | undefined {
  const normalizedId = normalizeModuleId(id);
  const marker = "/src/i18n/locales/";
  const markerIndex = normalizedId.indexOf(marker);

  if (markerIndex === -1) return undefined;

  const fileName = normalizedId.slice(markerIndex + marker.length);
  return localeChunkNames[fileName];
}

function appChunkFromModuleId(id: string): string | undefined {
  const normalizedId = normalizeModuleId(id);
  const uiRoot = normalizeModuleId(__dirname);

  // Match below ui/ only: the checkout path itself can contain a matcher, as
  // /src/ui does in the production image.
  if (!normalizedId.startsWith(`${uiRoot}/`)) return undefined;
  const modulePath = normalizedId.slice(uiRoot.length);

  for (const [chunkName, matchers] of Object.entries(appChunkGroups)) {
    const matches = matchers.some((matcher) => {
      if (matcher.endsWith("/")) return modulePath.startsWith(matcher);
      return modulePath === matcher;
    });

    if (matches) return chunkName;
  }

  return undefined;
}

function packageNameFromModuleId(id: string): string | undefined {
  const normalizedId = normalizeModuleId(id);
  const nodeModulesIndex = normalizedId.lastIndexOf("/node_modules/");

  if (nodeModulesIndex === -1) return undefined;

  const packagePath = normalizedId.slice(
    nodeModulesIndex + "/node_modules/".length,
  );
  const [firstSegment, secondSegment] = packagePath.split("/");

  if (!firstSegment) return undefined;
  if (firstSegment.startsWith("@")) return `${firstSegment}/${secondSegment}`;

  return firstSegment;
}

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const localeChunk = localeChunkFromModuleId(id);
          if (localeChunk) return localeChunk;

          const packageName = packageNameFromModuleId(id);

          if (packageName) {
            for (const [chunkName, packages] of Object.entries(
              vendorChunkGroups,
            )) {
              if (packages.includes(packageName)) return chunkName;
            }
          }

          return appChunkFromModuleId(id);
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: true,
    port: Number(process.env.AISETS_UI_PORT) || 5174,
    watch: {
      usePolling: true,
      interval: 500,
    },
    proxy: {
      "/api": `http://127.0.0.1:${process.env.AISETS_PORT || "19520"}`,
    },
  },
});
