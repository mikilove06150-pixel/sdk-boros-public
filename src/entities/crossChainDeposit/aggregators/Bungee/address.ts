import { Address, ethAddress, isAddressEqual, zeroAddress } from 'viem';

// Convert SDK address (zeroAddress) → Bungee address (0xeeee) for API requests
export function toBungeeAddress(address: Address): Address {
  return isAddressEqual(address, zeroAddress) ? ethAddress : address;
}

// Convert Bungee address (0xeeee) → SDK address (zeroAddress) for API responses
export function fromBungeeAddress(address: Address): Address {
  return isAddressEqual(address, ethAddress) ? zeroAddress : address;
}
