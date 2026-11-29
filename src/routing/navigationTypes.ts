/**
 * 모달 닫기와 안전한 뒤로가기를 위한 이력 타입.
 * 요구사항으로 받은 정의를 그대로 옮겼고, 다른 파일에서 쓰도록 export만 붙였다.
 */

export type AppSessionId = string;
export type NavigationEntryId = string;
export type RouterLocationKey = string;

export type ModalOwner =
  | "calendar"
  | "statistics"
  | "settings"
  | "teams";

/**
 * routeState에서 검증한 앱 내부 URL만 생성한다.
 * 외부 URL이나 임의 문자열을 그대로 대입하지 않는다.
 */
declare const internalHrefBrand: unique symbol;

export type InternalHref = string & {
  readonly [internalHrefBrand]: true;
};

/** 이력에서 비교할 위치 정보 */
export interface EntryReference {
  entryId: NavigationEntryId;
  locationKey: RouterLocationKey;
  href: InternalHref;
}

/**
 * 모달을 앱 내부에서 push로 열 때 남기는 복귀 후보.
 * 이 정보가 있다는 사실만으로 뒤로가기를 허용하지 않는다.
 */
export interface ModalReturnCandidate {
  version: 1;
  kind: "modal-push";

  sessionId: AppSessionId;

  /** 이번 모달 이력에 부여한 ID */
  modalEntryId: NavigationEntryId;

  /** 이 상태가 연결된 모달 URL */
  modalHref: InternalHref;

  owner: ModalOwner;

  /** 모달을 열기 직전의 앱 이력 */
  previous: EntryReference;
}

/** React Router의 location.state에 저장할 앱 전용 영역 */
export interface HockeyLocationState {
  hockeyNavigation?: ModalReturnCandidate;
}

/**
 * 앱이 별도로 추적하는 실제 방문 이력.
 * 새 페이지나 모달 이동이 확정된 뒤 등록한다.
 */
export interface TrackedNavigationEntry extends EntryReference {
  sessionId: AppSessionId;
  previousEntryId: NavigationEntryId | null;
}

export interface NavigationLedger {
  version: 1;
  sessionId: AppSessionId;
  entries: TrackedNavigationEntry[];
  currentIndex: number;
}

/** 안전한 뒤로가기를 허용할 수 없는 이유 */
export type ReturnFallbackReason =
  | "direct-entry"
  | "invalid-state"
  | "session-mismatch"
  | "current-entry-mismatch"
  | "previous-entry-unverified";

/**
 * 런타임 검증을 마친 실제 닫기 동작.
 * 검증 실패 시에는 항상 replace로 복귀한다.
 */
export type ModalClosePlan =
  | {
      action: "back";
      delta: -1;
      expectedPrevious: EntryReference;
    }
  | {
      action: "replace";
      href: InternalHref;
      reason: ReturnFallbackReason;
    };

export interface ResolveModalCloseInput {
  /** location.state는 신뢰하지 않고 unknown으로 받는다. */
  locationState: unknown;

  currentLocation: {
    key: RouterLocationKey;
    href: InternalHref;
  };

  ledger: NavigationLedger | null;

  /** 소유 페이지가 계산한 직접 진입용 복귀 목적지 */
  fallbackHref: InternalHref;
}

export type ResolveModalClose = (
  input: ResolveModalCloseInput,
) => ModalClosePlan;
