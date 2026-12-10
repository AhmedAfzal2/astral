import Constants from "expo-constants";
import { Link, Stack } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

function Credit({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-1.5 border-b border-white/10 bg-char p-4">
      <Text className="text-base font-semibold text-white">{title}</Text>
      {children}
    </View>
  );
}

function Body({ children }: { children: ReactNode }) {
  return <Text className="text-sm leading-5 text-white/70">{children}</Text>;
}

function ExternalLink({ href, children }: { href: `https://${string}`; children: string }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" hitSlop={6} className="self-start py-0.5">
        <Text className="text-sm font-medium text-cream">{children}</Text>
      </Pressable>
    </Link>
  );
}

/** App version and the data and services the community uses, with the credit each one asks for. */
export function AboutScreen() {
  const version = Constants.expoConfig?.version;
  return (
    <ScrollView className="flex-1 bg-char" contentContainerClassName="pb-12">
      <Stack.Screen options={{ title: "About" }} />
      <View className="items-center gap-1 p-6">
        <Text className="text-2xl font-bold text-white">Astral</Text>
        {version ? <Text className="text-sm text-white/50">Version {version}</Text> : null}
      </View>

      <Text className="px-4 pb-2 text-sm font-medium uppercase text-white/50">Credits</Text>
      <View className="border-t border-white/10">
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
