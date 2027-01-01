import { useState, type ReactNode } from "react";
import { Image as NativeImage, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { artworkFrames, isPhoto, type ArtworkName, type photoFiles } from "../../assets/travelverse/artwork";

const board = require("../../../../design/gptimage-119014.png");
const photos = {
  hero: require("../../assets/travelverse/fuji-pagoda.jpg"),
  kyoto: require("../../assets/travelverse/kyoto-street.jpg"),
  kyotoCanal: require("../../assets/travelverse/kyoto-canal.jpg"),
  fuji: require("../../assets/travelverse/fuji.jpg"),
  kyotoPagoda: require("../../assets/travelverse/kyoto-hero.jpg"),
  santorini: require("../../assets/travelverse/santorini.jpg"),
  santoriniVillage: require("../../assets/travelverse/oia.jpg"),
  santoriniCoast: require("../../assets/travelverse/aegean.jpg"),
  paris: require("../../assets/travelverse/paris.jpg"),
  rome: require("../../assets/travelverse/rome.jpg"),
  barcelona: require("../../assets/travelverse/barcelona.jpg"),
  tokyo: require("../../assets/travelverse/tokyo.jpg"),
  dali: require("../../assets/travelverse/dali.jpg"),
  hokkaido: require("../../assets/travelverse/hokkaido.jpg"),
} satisfies Record<keyof typeof photoFiles, number>;
export type Artwork = ArtworkName | number;

type Props = { source: Artwork; accessibilityLabel?: string; style?: StyleProp<ViewStyle>; children?: ReactNode; focalY?: number; stretch?: boolean };
export function Image({ source, style, accessibilityLabel, children, focalY, stretch }: Props) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const photo = typeof source === "number" ? source : isPhoto(source) ? photos[source] : undefined;
  const frame = typeof source === "string" && !isPhoto(source) ? artworkFrames[source] : undefined;
  const cover = frame ? Math.max(size.width / frame.width, size.height / frame.height) : 1;
  const scaleX = stretch && frame ? size.width / frame.width : cover;
  const scaleY = stretch && frame ? size.height / frame.height : cover;
  const dimensions = photo && focalY !== undefined ? NativeImage.resolveAssetSource(photo) : undefined;
  const photoHeight = dimensions ? Math.max(size.height, size.width * dimensions.height / dimensions.width) : size.height;
  return <View accessibilityLabel={accessibilityLabel} accessible={!!accessibilityLabel} style={[style, { overflow: "hidden" }]} onLayout={e => {
    const { width, height } = e.nativeEvent.layout;
    if (size.width !== width || size.height !== height) setSize({ width, height });
  }}>
    {frame ? (scaleX > 0 && scaleY > 0 && <NativeImage accessible={false} source={board} resizeMode="stretch" style={{ position: "absolute", width: 1024 * scaleX, height: 1024 * scaleY, left: (size.width - frame.width * scaleX) / 2 - frame.x * scaleX, top: (size.height - frame.height * scaleY) / 2 - frame.y * scaleY }} />) : <NativeImage accessible={false} source={photo} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: "100%", height: dimensions ? photoHeight : "100%", top: (size.height - photoHeight) * (focalY ?? 0.5) }]} />}
    {children}
  </View>;
}
