import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useState } from "react";
import { StatusBar } from "expo-status-bar";
import { color } from "../src/travelverse/ui";

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, headerStyle: { backgroundColor: color.bg }, headerTintColor: color.ink, headerShadowVisible: false, headerTitleAlign: "center", contentStyle: { backgroundColor: color.bg } }} />
    </QueryClientProvider>
  );
}
