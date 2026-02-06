import { randomBytes } from 'node:crypto';
import { Address, Hex, WalletClient, hashTypedData } from 'viem';
import { getUserAddressFromWalletClient } from '..';
import { EIP712_DOMAIN_TYPES, createPendleBorosRouterDomain } from './common';

export function generateOrderSalt(): bigint {
  const saltBytes = randomBytes(32);
  return BigInt(`0x${saltBytes.toString('hex')}`);
}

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
  salt?: bigint;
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

export function hashAcceptOTCTradeMessage(message: AcceptOTCTradeMessage, routerAddress?: Address): Hex {
  const trade = {
    ...message.trade,
    salt: message.trade.salt ?? generateOrderSalt(),
  };
  return hashTypedData({
    domain: createPendleBorosRouterDomain(routerAddress),
    types: {
      EIP712Domain: EIP712_DOMAIN_TYPES,
      OTCTradeReq: OTC_TRADE_REQ_TYPES,
      AcceptOTCTradeMessage: ACCEPT_OTC_TRADE_MESSAGE_TYPES,
    },
    primaryType: 'AcceptOTCTradeMessage',
    message: {
      trade,
      accountId: message.accountId,
      cross: message.cross,
      expiry: message.expiry,
    },
  });
}

export async function signAcceptOTCTradeMessage(
  walletClient: WalletClient,
  message: AcceptOTCTradeMessage
): Promise<Hex> {
  const account = await getUserAddressFromWalletClient(walletClient);
  const trade = {
    ...message.trade,
    salt: message.trade.salt ?? generateOrderSalt(),
  };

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
      trade,
      accountId: message.accountId,
      cross: message.cross,
      expiry: message.expiry,
    },
  });
}

export async function signApproveOTCTradeMessage(
  walletClient: WalletClient,
  message: ApproveOTCTradeMessage
): Promise<Hex> {
  const account = await getUserAddressFromWalletClient(walletClient);
  const trade = {
    ...message.trade,
    salt: message.trade.salt ?? 0n,
  };

  return walletClient.signTypedData({
    account: walletClient.account ?? account,
    domain: createPendleBorosRouterDomain(),
    types: {
      EIP712Domain: EIP712_DOMAIN_TYPES,
      OTCTradeReq: OTC_TRADE_REQ_TYPES,
      ApproveOTCTradeMessage: APPROVE_OTC_TRADE_MESSAGE_TYPES,
    },
    primaryType: 'ApproveOTCTradeMessage',
    message: {
      trade,
      makerAccountId: message.makerAccountId,
      makerCross: message.makerCross,
      takerAccountId: message.takerAccountId,
      takerCross: message.takerCross,
      minHRMaker: message.minHRMaker,
      minHRTaker: message.minHRTaker,
      expiry: message.expiry,
    },
  });
}

export const CANCEL_OTC_TRADE_MESSAGE_TYPES = [{ name: 'tradeId', type: 'bytes32' }] as const;

export interface CancelOTCTradeMessage {
  tradeId: Hex;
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
