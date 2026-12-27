import type { AlbumGroup } from "../../../types/album";

export interface AlbumCardProps {
	album: AlbumGroup;
	index?: number;
}

export interface PhotoCardProps {
	src: string;
	alt?: string;
	albumId: string;
	index?: number;
	eager?: boolean;
	priority?: "high" | "auto";
	useManifestLightbox?: boolean;
}
