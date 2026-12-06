import MapView, { Marker, type MapStyleElement } from "react-native-maps";
import { Text, View } from "react-native";
import { Avatar } from "../components/Avatar";
import type { NearbyPerson } from "./sampleNearby";

const NIGHT_STYLE: MapStyleElement[] = [
  { elementType: "geometry", stylers: [{ color: "#1b2236" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8a93b2" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1b2236" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2c3550" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0d1220" }] },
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
      <View className={`rounded-full p-0.5 ${selected ? "bg-amber-300" : "bg-white"}`}>
        <Avatar path={path} username={username} size={selected ? 48 : 40} />
      </View>
      <Text className="mt-1 rounded bg-black/60 px-1.5 py-0.5 text-xs font-medium text-white" numberOfLines={1}>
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
