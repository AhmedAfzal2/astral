import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { PersonPin, PHOTO_PIN, YOU_DOT, YouPin } from "./NearbyPins";
import { type NearbyPerson, offsetKm, sharedObjectLinks } from "./sampleNearby";

const RINGS_KM = [10, 25, 50];
const MAX_KM = 50;
const PIN_WIDTH = 100;
const LINE_WIDTH = 1.5;
/** Space kept free around the largest ring. */
const MARGIN = 12;

type Props = {
  center: { latitude: number; longitude: number };
  people: NearbyPerson[];
  selectedId: string | null;
  onSelect: (person: NearbyPerson | null) => void;
};

type Point = { x: number; y: number };

/** A straight line between two points: a thin bar, turned around its middle. */
function Link({ from, to, opacity }: { from: Point; to: Point; opacity: number }) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return (
    <View
      className="absolute bg-cream"
      style={{
        left: (from.x + to.x - length) / 2,
        top: (from.y + to.y - LINE_WIDTH) / 2,
        width: length,
        height: LINE_WIDTH,
        opacity,
        transform: [{ rotate: `${Math.atan2(to.y - from.y, to.x - from.x)}rad` }],
      }}
    />
  );
}

/**
 * You in the middle and nearby people around you, in their real direction (north up). Distance
 * is drawn on a square root scale so close people are not crowded into the middle. Lines join
 * people who have photographed the same object.
 */
export function NearbyGraph({ center, people, selectedId, onSelect }: Props) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  const layout = useMemo(() => {
    if (!size) return null;
    const cx = size.width / 2;
    const cy = size.height / 2;
    // The pin of someone on the largest ring reaches past it, so it also has to fit in the height.
    const maxRadius = Math.min(cx - MARGIN, cy - PHOTO_PIN);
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

  const links = useMemo(() => sharedObjectLinks(people), [people]);

  return (
    <Pressable className="flex-1 bg-char" onPress={() => onSelect(null)} accessible={false}>
      <View className="flex-1" onLayout={(event) => setSize(event.nativeEvent.layout)}>
        {layout ? (
          <>
            {RINGS_KM.map((km) => {
              const r = layout.radiusFor(km);
              return (
                <View
                  key={km}
                  className="absolute rounded-full border border-white/10"
                  style={{ left: layout.cx - r, top: layout.cy - r, width: r * 2, height: r * 2 }}
                />
              );
            })}
            {links.map(({ a, b }) => {
              const active = selectedId === null || selectedId === a.id || selectedId === b.id;
              return (
                <Link
                  key={`${a.id}-${b.id}`}
                  from={layout.points.get(a.id)!}
                  to={layout.points.get(b.id)!}
                  opacity={active ? 0.55 : 0.15}
                />
              );
            })}

            {RINGS_KM.map((km) => (
              <Text
                key={km}
                className="absolute w-full text-center text-caption text-white/50"
                style={{ top: layout.cy - layout.radiusFor(km) - 18 }}
              >
                {km} km
              </Text>
            ))}

            <View className="absolute w-full" style={{ top: layout.cy - YOU_DOT / 2 }}>
              <YouPin />
            </View>

            {people.map((person) => {
              const point = layout.points.get(person.id)!;
              return (
                <Pressable
                  key={person.id}
                  onPress={() => onSelect(person)}
                  accessibilityRole="button"
                  accessibilityLabel={`${person.username}, about ${Math.round(point.distance)} km away`}
                  className="absolute"
                  style={{ left: point.x - PIN_WIDTH / 2, top: point.y - PHOTO_PIN / 2, width: PIN_WIDTH }}
                >
                  <PersonPin person={person} selected={person.id === selectedId} />
                </Pressable>
              );
            })}
          </>
        ) : null}
      </View>
      <Text className="px-[16px] pb-[20px] text-center text-label text-white/70">
        A line joins two people who photographed the same object.
      </Text>
    </Pressable>
  );
}
