import Constants from "expo-constants";
import { Link, Stack } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

function Credit({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-1.5 border-b border-zinc-200 bg-white p-4">
      <Text className="text-base font-semibold text-zinc-900">{title}</Text>
      {children}
    </View>
  );
}

function Body({ children }: { children: ReactNode }) {
  return <Text className="text-sm leading-5 text-zinc-700">{children}</Text>;
}

function ExternalLink({ href, children }: { href: `https://${string}`; children: string }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" hitSlop={6} className="self-start py-0.5">
        <Text className="text-sm font-medium text-indigo-700">{children}</Text>
      </Pressable>
    </Link>
  );
}

/** App version and the data and services the community uses, with the credit each one asks for. */
export function AboutScreen() {
  const version = Constants.expoConfig?.version;
  return (
    <ScrollView className="flex-1 bg-zinc-50" contentContainerClassName="pb-12">
      <Stack.Screen options={{ title: "About" }} />
      <View className="items-center gap-1 p-6">
        <Text className="text-2xl font-bold text-zinc-900">Astral</Text>
        {version ? <Text className="text-sm text-zinc-500">Version {version}</Text> : null}
      </View>

      <Text className="px-4 pb-2 text-sm font-medium uppercase text-zinc-500">Credits</Text>
      <View className="border-t border-zinc-200">
        <Credit title="Deep-sky catalogue: OpenNGC">
          <Body>
            Target names, types, positions, sizes and brightness come from OpenNGC by Mattia Verga, licensed under
            CC BY-SA 4.0. Astral&apos;s target list is adapted from it, with some names added or corrected, and is
            shared under the same licence.
          </Body>
          <ExternalLink href="https://github.com/mattiaverga/OpenNGC">OpenNGC on GitHub</ExternalLink>
          <ExternalLink href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0 licence</ExternalLink>
        </Credit>
        <Credit title="Plate solving: Astrometry.net">
          <Body>
            When &quot;Find what&apos;s in this photo&quot; is on, the photo is sent to Astrometry.net to work out
            where it is in the sky. It is sent privately: not listed publicly, and not for others to use or change.
          </Body>
          <Body>Lang, Hogg, Mierle, Blanton &amp; Roweis 2010, The Astronomical Journal 139, 1782.</Body>
          <ExternalLink href="https://nova.astrometry.net">nova.astrometry.net</ExternalLink>
        </Credit>
        <Credit title="Object names">
          <Body>Common names of objects were checked against Wikipedia.</Body>
        </Credit>
      </View>
    </ScrollView>
  );
}
