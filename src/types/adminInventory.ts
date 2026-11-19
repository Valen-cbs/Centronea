import type { AutoCatalogItem } from './domain.js';

export type VehicleAction = (auto: AutoCatalogItem) => void;

export interface AdminInventoryListProps {
  autos?: AutoCatalogItem[];
  saving?: boolean;
  loading?: boolean;
  searchValue?: string;
  onSearch?: (query: string) => void;
  sortBy?: string;
  onSortChange?: (sortBy: string) => void;
  pagination?: { page: number; totalPages: number; total: number; hasMore: boolean };
  onPageChange?: (page: number) => void;
  onOpenPhotos?: VehicleAction | null;
  showSearch?: boolean;
  showResultCount?: boolean;
}
