import Constants from "expo-constants";
import { Link, Stack } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

function Credit({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-[6px] pt-[24px]">
      <Text className="text-heading font-semibold text-white">{title}</Text>
      {children}
    </View>
  );
}

function Body({ children }: { children: ReactNode }) {
  return <Text className="text-label text-white/70">{children}</Text>;
}

function ExternalLink({ href, children }: { href: `https://${string}`; children: string }) {
  return (
    <Link href={href} asChild>
      <Pressable
        accessibilityRole="link"
        className="-my-[8px] min-h-[48px] justify-center self-start active:opacity-70"
      >
        <Text className="text-label font-semibold text-cream">{children}</Text>
      </Pressable>
    </Link>
  );
}

/** App version and the data and services the community uses, with the credit each one asks for. */
export function AboutScreen() {
  const version = Constants.expoConfig?.version;
  return (
    <ScrollView className="flex-1 bg-char" contentContainerClassName="px-[16px] pb-[32px] pt-[12px]">
      <Stack.Screen options={{ title: "About" }} />
      <Text className="text-display font-bold text-white">Astral</Text>
      {version ? <Text className="text-label text-white/50">Version {version}</Text> : null}

      <Credit title="Deep sky objects">
        <Body>
          Target names, types, positions, sizes and brightness come from OpenNGC by Mattia Verga, licensed under
          CC BY-SA 4.0. Astral&apos;s target list is adapted from it, with some names added or corrected, and is
          shared under the same licence.
        </Body>
        <View className="flex-row flex-wrap gap-x-[24px]">
          <ExternalLink href="https://github.com/mattiaverga/OpenNGC">OpenNGC on GitHub</ExternalLink>
          <ExternalLink href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0 licence</ExternalLink>
        </View>
      </Credit>
      <Credit title="Finding objects in photos">
        <Body>
          When &quot;Find what&apos;s in this photo&quot; is on, the photo is sent to Astrometry.net to work out
          where it is in the sky. It is sent privately: not listed publicly, and not for others to use or change.
          If Astrometry.net is unavailable or finds no match, the photo is sent to Steersman, which does not store
          it.
        </Body>
        <Body>Lang, Hogg, Mierle, Blanton &amp; Roweis 2010, The Astronomical Journal 139, 1782.</Body>
        <ExternalLink href="https://nova.astrometry.net">nova.astrometry.net</ExternalLink>
        <ExternalLink href="https://solve.steersman.com">solve.steersman.com</ExternalLink>
      </Credit>
      <Credit title="Object names">
        <Body>Common names of objects were checked against Wikipedia.</Body>
      </Credit>
    </ScrollView>
  );
}
