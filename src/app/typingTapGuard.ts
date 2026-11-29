/**
 * 휴대폰에서 한글을 입력하던 중(마지막 글자가 아직 조합 중) 바로 버튼을 누르면,
 * 누르는 순간 입력칸이 포커스를 잃으며 조합이 끝나고 화면이 조금 움직여 그 탭이 버튼 클릭으로 이어지지 않는다.
 * (예: 팀 이름을 쓰고 바로 '팀 추가'를 눌렀는데 아무 일도 없음)
 *
 * 그래서 입력칸에 포커스가 있을 때 버튼류를 누르면
 *  1) 누르는 순간(pointerdown)에는 입력칸 포커스를 그대로 두어 화면이 움직이지 않게 하고,
 *  2) 클릭이 버튼에 도착한 뒤(click, 캡처 단계) 입력칸을 blur해 조합 중인 글자를 확정한 다음
 *     버튼의 원래 동작이 확정된 값으로 실행되게 한다.
 */
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'tel', 'url', 'password', 'number']);
const PRESSABLE = 'button, label, [role="button"], [role="radio"], [role="switch"], [role="tab"], [role="checkbox"]';

function isTextField(element: Element | null): element is HTMLInputElement | HTMLTextAreaElement {
  if (element instanceof HTMLTextAreaElement) return true;
  return element instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(element.type);
}

function pressedControl(event: Event, active: Element): Element | null {
  const control = event.target instanceof Element ? event.target.closest(PRESSABLE) : null;
  if (!control || control.contains(active)) return null;
  // 입력칸에 연결된 label(입력칸 자신을 누른 것)은 건드리지 않는다.
  if (control instanceof HTMLLabelElement && control.control === active) return null;
  if (control instanceof HTMLButtonElement && control.disabled) return null;
  return control;
}

export function installTypingTapGuard(doc: Document = document): () => void {
  const onPointerDown = (event: PointerEvent) => {
    const active = doc.activeElement;
    if (!isTextField(active) || !pressedControl(event, active)) return;
    event.preventDefault();
  };
  const onClick = (event: MouseEvent) => {
    const active = doc.activeElement;
    if (!isTextField(active) || !pressedControl(event, active)) return;
    active.blur();
  };
  doc.addEventListener('pointerdown', onPointerDown, true);
  doc.addEventListener('click', onClick, true);
  return () => {
    doc.removeEventListener('pointerdown', onPointerDown, true);
    doc.removeEventListener('click', onClick, true);
  };
}
