export type SavedAddress = {
  addressId: number;
  label: string | null;
  city: string;
  street: string;
  house: string;
  apartment: string | null;
  latitude: number;
  longitude: number;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};
