import { Canvas, Circle, DashPathEffect, Line, vec } from "@shopify/react-native-skia";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { palette, withAlpha } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";
import { Avatar } from "../components/Avatar";
import { type NearbyPerson, offsetKm, sharedTargetLinks } from "./sampleNearby";

const RINGS_KM = [10, 25, 50];
const MAX_KM = 60;
const AVATAR = 40;
const ME_AVATAR = 52;

type Me = { username: string | null; avatar_path: string | null };

type Props = {
  center: { latitude: number; longitude: number };
  me: Me;
  people: NearbyPerson[];
  selectedId: string | null;
  onSelect: (person: NearbyPerson | null) => void;
};

/**
 * You in the middle and nearby people around you, in their real direction (north up). Distance
 * is drawn on a square root scale so close people are not crowded into the middle. Lines join
 * people who have photographed the same objects.
 */
export function NearbyGraph({ center, me, people, selectedId, onSelect }: Props) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  const layout = useMemo(() => {
    if (!size) return null;
    const cx = size.width / 2;
    const cy = size.height / 2;
    const maxRadius = Math.min(size.width, size.height) / 2 - AVATAR;
    const radiusFor = (km: number) => maxRadius * Math.sqrt(Math.min(km, MAX_KM) / MAX_KM);
    const points = new Map(
      people.map((person) => {
        const { east, north, distance } = offsetKm(center, person);
        const r = radiusFor(distance) / (distance || 1);
        return [person.id, { x: cx + east * r, y: cy - north * r, distance }];
      }),
    );
    return { cx, cy, radiusFor, points };
  }, [size, people, center]);

  const links = useMemo(() => sharedTargetLinks(people), [people]);

  return (
    <Pressable
      className="flex-1 bg-char"
      onPress={() => onSelect(null)}
      onLayout={(event) => setSize(event.nativeEvent.layout)}
      accessible={false}
    >
      {layout ? (
        <>
          <Canvas style={{ flex: 1 }}>
            {RINGS_KM.map((km) => (
              <Circle key={km} cx={layout.cx} cy={layout.cy} r={layout.radiusFor(km)} style="stroke" strokeWidth={1} color={withAlpha("#FFFFFF", 0.15)}>
                <DashPathEffect intervals={[4, 6]} />
              </Circle>
            ))}
            {people.map((person) => {
              const point = layout.points.get(person.id)!;
              const active = selectedId === null || selectedId === person.id;
              return (
                <Line
                  key={person.id}
                  p1={vec(layout.cx, layout.cy)}
                  p2={vec(point.x, point.y)}
                  strokeWidth={1}
                  color={withAlpha("#FFFFFF", active ? 0.25 : 0.06)}
                />
              );
            })}
            {links.map(({ a, b, shared }) => {
              const pa = layout.points.get(a.id)!;
              const pb = layout.points.get(b.id)!;
              const active = selectedId === null || selectedId === a.id || selectedId === b.id;
              return (
                <Line
                  key={`${a.id}-${b.id}`}
                  p1={vec(pa.x, pa.y)}
                  p2={vec(pb.x, pb.y)}
                  strokeWidth={1 + shared.length}
                  color={withAlpha(palette.cream, active ? 0.7 : 0.12)}
                />
              );
            })}
          </Canvas>

          {RINGS_KM.map((km) => (
            <Text
              key={km}
              className="absolute text-caption text-white/40"
              style={{ left: layout.cx + 4, top: layout.cy - layout.radiusFor(km) - 16 }}
            >
              {km} km
            </Text>
          ))}

          <View
            className="absolute rounded-full bg-tide p-[2px]"
            style={{ left: layout.cx - ME_AVATAR / 2 - 2, top: layout.cy - ME_AVATAR / 2 - 2 }}
            accessibilityLabel="You"
          >
            <Avatar path={me.avatar_path} username={me.username} size={ME_AVATAR} />
          </View>

          {people.map((person) => {
            const point = layout.points.get(person.id)!;
            const selected = person.id === selectedId;
            return (
              <Pressable
                key={person.id}
                onPress={() => onSelect(person)}
                accessibilityRole="button"
                accessibilityLabel={`${person.username}, about ${Math.round(point.distance)} km away`}
                android_ripple={ripple.icon}
                hitSlop={6}
                className="absolute items-center"
                style={{ left: point.x - 50, top: point.y - AVATAR / 2 - 2, width: 100 }}
              >
                <View className={`rounded-full p-[2px] ${selected ? "bg-cream" : "bg-white/80"}`}>
                  <Avatar path={person.avatar_path} username={person.username} size={AVATAR} />
                </View>
                <Text className="mt-[2px] text-caption font-medium text-white" numberOfLines={1}>
                  {person.username}
                </Text>
              </Pressable>
            );
          })}
        </>
      ) : null}
    </Pressable>
  );
}
