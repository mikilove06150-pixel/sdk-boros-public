import { Address, Hex } from 'viem';

export const BUNGEE_API = 'https://public-backend.bungee.exchange';

export type BungeeToken = {
  chainId: number;
  address: Address;
  name: string;
  symbol: string;
  decimals: number;
  logoURI: string;
  icon?: string;
};

export type BungeeQuoteRequest = {
  userAddress: Address;
  originChainId: number;
  destinationChainId: number;
  inputAmount: string;
  inputToken: Address;
  receiverAddress: Address;
  outputToken: Address;

  slippage?: number;
  refuel?: boolean;
  enableManual?: boolean;
  enableMultipleAutoRoutes?: boolean;
  excludeBridges?: string[];
  useInbox?: boolean;
};

export type BungeeTxData = {
  data: Hex;
  to: Address;
  chainId: number;
  value: string;
  type?: string;
};

export type BungeeAutoRoute = {
  userOp: string;
  requestHash: string;
  output: {
    token: BungeeToken;
    amount: string;
    priceInUsd: number;
    valueInUsd: number;
    minAmountOut: string;
    effectiveReceivedInUsd: number;
  };
  requestType: 'SINGLE_OUTPUT_REQUEST' | 'SWAP_REQUEST';
  approvalData?: {
    spenderAddress: Address;
    amount: string;
    tokenAddress: Address;
    userAddress: Address;
  };
  affiliateFee?: {
    token: BungeeToken;
    amount: string;
    feeTakerAddress: Address;
  };
  gasFee?: {
    gasToken: BungeeToken;
    gasLimit: string;
    gasPrice: string;
    estimatedFee: string;
    feeInUsd: number;
  };
  slippage: number;
  txData?: BungeeTxData;
  estimatedTime: number;
  routeDetails: {
    name: string;
    logoURI: string;
    routeFee: {
      token: BungeeToken;
      amount: string;
      feeInUsd: number;
      priceInUsd: number;
    } | null;
  };
  quoteId: string;
  quoteExpiry: number;
  routeTags: ('MAX_OUTPUT' | 'SUGGESTED' | 'FASTEST')[];
};

export type BungeeQuoteResponse = {
  success: boolean;
  statusCode: number;
  result?: {
    originChainId: number;
    destinationChainId: number;
    userAddress: Address;
    receiverAddress: Address;
    input: {
      token: BungeeToken;
      amount: string;
      priceInUsd: number;
      valueInUsd: number;
    };
    destinationExec?: unknown;
    autoRoute?: unknown;
    autoRoutes?: BungeeAutoRoute[];
  };
  message?: string;
};

export type BungeeStatusRequest = {
  txHash: Hex;
  originChainId?: number;
};

export type BungeeStatusResponse = {
  success: boolean;
  statusCode: number;
  result: Array<{
    hash: Hex;
    originData: {
      txHash: Hex;
      input: unknown | null;
      status: BungeeRequestStatus;
      originChainId: number | null;
      userAddress: Address | null;
      timestamp: number | null;
    };
    destinationData: {
      output: unknown | null;
      status: BungeeRequestStatus;
      destinationChainId: number | null;
      receiverAddress: Address | null;
      txHash: Hex | null;
      timestamp: number | null;
    };
    routeDetails: unknown | null;
    bungeeStatusCode: number;
    refund: unknown | null;
  }>;
  message: string | null;
};

export enum BungeeRequestStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}
