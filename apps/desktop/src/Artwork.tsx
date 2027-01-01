import type { ComponentPropsWithoutRef } from 'react';
import board from '../../../design/gptimage-119014.png';
import { artworkFrames, isPhoto, photoFiles, type ArtworkName } from '../../mobile/assets/travelverse/artwork';

export type { ArtworkName };
const photos = import.meta.glob<string>('../../mobile/assets/travelverse/*.jpg', { eager: true, query: '?url', import: 'default' });

type ArtworkProps = Omit<ComponentPropsWithoutRef<'svg'>, 'name' | 'children'> & {
  name: ArtworkName;
  alt?: string;
};

export function Artwork({ name, alt = '', style, ...props }: ArtworkProps) {
  if (isPhoto(name)) {
    const file = photoFiles[name];
    return <img src={photos['../../mobile/assets/travelverse/' + file]} className="tv-photo" alt={alt} draggable={false} style={style} />;
  }
  const { x, y, width, height } = artworkFrames[name];
  return (
    <svg
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt || undefined}
      focusable="false"
      viewBox={`${x} ${y} ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      style={{ display: 'block', width: '100%', height: '100%', overflow: 'hidden', ...style }}
      {...props}
    >
      <image href={board} width="1024" height="1024" />
    </svg>
  );
}
