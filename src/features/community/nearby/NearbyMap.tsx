import MapView, { Marker, type MapStyleElement } from "react-native-maps";
import { Text, View } from "react-native";
import { mix, palette } from "@/shared/theme";
import { Avatar } from "../components/Avatar";
import type { NearbyPerson } from "./sampleNearby";

const NIGHT_STYLE: MapStyleElement[] = [
  { elementType: "geometry", stylers: [{ color: palette.ink }] },
  { elementType: "labels.text.fill", stylers: [{ color: mix(palette.ink, "#FFFFFF", 0.5) }] },
  { elementType: "labels.text.stroke", stylers: [{ color: palette.ink }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: palette.deep }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: mix(palette.ink, "#000000", 0.5) }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
];

type Me = { username: string | null; avatar_path: string | null };

type Props = {
  center: { latitude: number; longitude: number };
  me: Me;
  people: NearbyPerson[];
  selectedId: string | null;
  onSelect: (person: NearbyPerson | null) => void;
};

function PersonPin({ username, path, selected, label }: { username: string | null; path: string | null; selected: boolean; label: string }) {
  return (
    <View className="items-center">
      <View className={`rounded-full p-[2px] ${selected ? "bg-cream" : "bg-white"}`}>
        <Avatar path={path} username={username} size={selected ? 48 : 40} />
      </View>
      <Text className="mt-[4px] rounded-[4px] bg-char/80 px-[6px] py-[2px] text-caption font-medium text-white" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** People on a map, each at the rough area of their latest photo. */
export function NearbyMap({ center, me, people, selectedId, onSelect }: Props) {
  return (
    <MapView
      style={{ flex: 1 }}
      initialRegion={{ ...center, latitudeDelta: 1.2, longitudeDelta: 1.2 }}
      customMapStyle={NIGHT_STYLE}
      userInterfaceStyle="dark"
      showsPointsOfInterests={false}
      toolbarEnabled={false}
      onPress={(event) => {
        if (event.nativeEvent.action !== "marker-press") onSelect(null);
      }}
    >
      <Marker coordinate={center} anchor={{ x: 0.5, y: 0.4 }} zIndex={1} accessibilityLabel="You">
        <PersonPin username={me.username} path={me.avatar_path} selected={false} label="You" />
      </Marker>
      {people.map((person) => (
        <Marker
          key={person.id}
          coordinate={{ latitude: person.latitude, longitude: person.longitude }}
          anchor={{ x: 0.5, y: 0.4 }}
          zIndex={person.id === selectedId ? 2 : 0}
          onPress={() => onSelect(person)}
          accessibilityLabel={person.username}
        >
          <PersonPin
            username={person.username}
            path={person.avatar_path}
            selected={person.id === selectedId}
            label={person.username}
          />
        </Marker>
      ))}
    </MapView>
  );
}
