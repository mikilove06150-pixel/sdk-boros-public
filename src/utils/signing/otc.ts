import { Address, Hex, WalletClient, encodeAbiParameters, hashTypedData, keccak256, parseAbiParameters } from 'viem';
import { getUserAddressFromWalletClient } from '..';
import { EIP712_DOMAIN_TYPES, createPendleBorosRouterDomain } from './common';

export const OTC_TRADE_REQ_TYPEHASH = keccak256(
  new TextEncoder().encode(
    'OTCTradeReq(uint24 marketId,int128 signedSize,int128 rate,address maker,address taker,uint256 salt)'
  )
);

export const ACCEPT_OTC_TRADE_MESSAGE_TYPEHASH = keccak256(
  new TextEncoder().encode(
    'AcceptOTCTradeMessage(OTCTradeReq trade,uint8 accountId,bool cross,uint64 expiry)' +
      'OTCTradeReq(uint24 marketId,int128 signedSize,int128 rate,address maker,address taker,uint256 salt)'
  )
);

export const APPROVE_OTC_TRADE_MESSAGE_TYPEHASH = keccak256(
  new TextEncoder().encode(
    'ApproveOTCTradeMessage(OTCTradeReq trade,uint8 makerAccountId,bool makerCross,uint8 takerAccountId,bool takerCross,int256 minHRMaker,int256 minHRTaker,uint64 expiry)' +
      'OTCTradeReq(uint24 marketId,int128 signedSize,int128 rate,address maker,address taker,uint256 salt)'
  )
);

export const EXECUTE_OTC_TRADE_MESSAGE_TYPEHASH = keccak256(
  new TextEncoder().encode(
    'ExecuteOTCTradeMessage(bytes32 makerMsgHash,bytes32 takerMsgHash,bytes execParams,uint64 expiry)'
  )
);

export const OTC_TRADE_REQ_TYPES = [
  { name: 'marketId', type: 'uint24' },
  { name: 'signedSize', type: 'int128' },
  { name: 'rate', type: 'int128' },
  { name: 'maker', type: 'address' },
  { name: 'taker', type: 'address' },
  { name: 'salt', type: 'uint256' },
] as const;

export const ACCEPT_OTC_TRADE_MESSAGE_TYPES = [
  { name: 'trade', type: 'OTCTradeReq' },
  { name: 'accountId', type: 'uint8' },
  { name: 'cross', type: 'bool' },
  { name: 'expiry', type: 'uint64' },
] as const;

export const APPROVE_OTC_TRADE_MESSAGE_TYPES = [
  { name: 'trade', type: 'OTCTradeReq' },
  { name: 'makerAccountId', type: 'uint8' },
  { name: 'makerCross', type: 'bool' },
  { name: 'takerAccountId', type: 'uint8' },
  { name: 'takerCross', type: 'bool' },
  { name: 'minHRMaker', type: 'int256' },
  { name: 'minHRTaker', type: 'int256' },
  { name: 'expiry', type: 'uint64' },
] as const;

export const EXECUTE_OTC_TRADE_MESSAGE_TYPES = [
  { name: 'makerMsgHash', type: 'bytes32' },
  { name: 'takerMsgHash', type: 'bytes32' },
  { name: 'execParams', type: 'bytes' },
  { name: 'expiry', type: 'uint64' },
] as const;

export interface OTCTradeReq {
  marketId: number;
  signedSize: bigint;
  rate: bigint;
  maker: Address;
  taker: Address;
  salt: bigint;
}

export interface AcceptOTCTradeMessage {
  trade: OTCTradeReq;
  accountId: number;
  cross: boolean;
  expiry: bigint;
}

export interface ApproveOTCTradeMessage {
  trade: OTCTradeReq;
  makerAccountId: number;
  makerCross: boolean;
  takerAccountId: number;
  takerCross: boolean;
  minHRMaker: bigint;
  minHRTaker: bigint;
  expiry: bigint;
}

export interface ExecuteOTCTradeMessage {
  makerMsgHash: Hex;
  takerMsgHash: Hex;
  execParams: Hex;
  expiry: bigint;
}

export function hashOTCTradeReq(req: OTCTradeReq): Hex {
  return keccak256(
    encodeAbiParameters(parseAbiParameters('bytes32, uint24, int128, int128, address, address, uint256'), [
      OTC_TRADE_REQ_TYPEHASH,
      req.marketId,
      req.signedSize,
      req.rate,
      req.maker,
      req.taker,
      req.salt,
    ])
  );
}

export function hashAcceptOTCTradeMessage(message: AcceptOTCTradeMessage, routerAddress?: Address): Hex {
  return hashTypedData({
    domain: createPendleBorosRouterDomain(routerAddress),
    types: {
      EIP712Domain: EIP712_DOMAIN_TYPES,
      OTCTradeReq: OTC_TRADE_REQ_TYPES,
      AcceptOTCTradeMessage: ACCEPT_OTC_TRADE_MESSAGE_TYPES,
    },
    primaryType: 'AcceptOTCTradeMessage',
    message: {
      trade: message.trade,
      accountId: message.accountId,
      cross: message.cross,
      expiry: message.expiry,
    },
  });
}

export function hashApproveOTCTradeMessage(message: ApproveOTCTradeMessage): Hex {
  const tradeHash = hashOTCTradeReq(message.trade);
  return keccak256(
    encodeAbiParameters(parseAbiParameters('bytes32, bytes32, uint8, bool, uint8, bool, int256, int256, uint64'), [
      APPROVE_OTC_TRADE_MESSAGE_TYPEHASH,
      tradeHash,
      message.makerAccountId,
      message.makerCross,
      message.takerAccountId,
      message.takerCross,
      message.minHRMaker,
      message.minHRTaker,
      message.expiry,
    ])
  );
}

export function hashExecuteOTCTradeMessage(message: ExecuteOTCTradeMessage): Hex {
  return keccak256(
    encodeAbiParameters(parseAbiParameters('bytes32, bytes32, bytes32, bytes32, uint64'), [
      EXECUTE_OTC_TRADE_MESSAGE_TYPEHASH,
      message.makerMsgHash,
      message.takerMsgHash,
      keccak256(message.execParams),
      message.expiry,
    ])
  );
}

export async function signAcceptOTCTradeMessage(
  walletClient: WalletClient,
  message: AcceptOTCTradeMessage
): Promise<Hex> {
  const account = await getUserAddressFromWalletClient(walletClient);

  return walletClient.signTypedData({
    account: walletClient.account ?? account,
    domain: createPendleBorosRouterDomain(),
    types: {
      EIP712Domain: EIP712_DOMAIN_TYPES,
      OTCTradeReq: OTC_TRADE_REQ_TYPES,
      AcceptOTCTradeMessage: ACCEPT_OTC_TRADE_MESSAGE_TYPES,
    },
    primaryType: 'AcceptOTCTradeMessage',
    message: {
      trade: message.trade,
      accountId: message.accountId,
      cross: message.cross,
      expiry: message.expiry,
    },
  });
}

export const CANCEL_OTC_TRADE_MESSAGE_TYPEHASH = keccak256(
  new TextEncoder().encode('CancelOTCTradeMessage(bytes32 tradeId)')
);

export const CANCEL_OTC_TRADE_MESSAGE_TYPES = [{ name: 'tradeId', type: 'bytes32' }] as const;

export interface CancelOTCTradeMessage {
  tradeId: Hex;
}

export function hashCancelOTCTradeMessage(message: CancelOTCTradeMessage): Hex {
  return keccak256(
    encodeAbiParameters(parseAbiParameters('bytes32, bytes32'), [CANCEL_OTC_TRADE_MESSAGE_TYPEHASH, message.tradeId])
  );
}

export async function signCancelOTCTradeMessage(
  walletClient: WalletClient,
  message: CancelOTCTradeMessage
): Promise<Hex> {
  const account = await getUserAddressFromWalletClient(walletClient);

  return walletClient.signTypedData({
    account: walletClient.account ?? account,
    domain: createPendleBorosRouterDomain(),
    types: {
      EIP712Domain: EIP712_DOMAIN_TYPES,
      CancelOTCTradeMessage: CANCEL_OTC_TRADE_MESSAGE_TYPES,
    },
    primaryType: 'CancelOTCTradeMessage',
    message: { tradeId: message.tradeId },
  });
}
