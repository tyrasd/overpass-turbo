// modal dialogs
import $ from "jquery";

import {formatHTML, raw} from "./html";

/** a button of the modal dialogs created by {@link showDialog} */
export interface DialogButton {
  name: string;
  callback?: () => void;
}

/** shows a dialog, `content` is html: build it using {@link formatHTML} */
export function showDialog(
  title: string,
  content: string,
  buttons: DialogButton[]
): void {
  const dialogContent = formatHTML`\
      <div class="modal is-active" tabindex="-1">\
        <div class="modal-background"></div>\
        <div class="modal-card" role="dialog" aria-modal="true">\
          <header class="modal-card-head">\
            <p class="modal-card-title">${title}</p>\
            <button type="button" class="delete" aria-label="close"></button>\
          </header>\
          <section class="modal-card-body">\
            ${raw(content)}\
          </section>\
          <footer class="modal-card-foot">\
            <div class="level">\
              <div class="level-right">\
                <div class="level-item">\
                </div>\
              </div>\
            </div>\
          </footer>\
        </div>\
      </div>\
    `;

  // Create modal in body
  const element = $(dialogContent);
  const close = () => $(element).remove();
  // Handle close event
  $(".delete", element).click(close);
  $(".modal-background", element).click(close);

  // Add all the buttons
  for (const index in buttons) {
    const button = buttons[index];
    $(formatHTML`<button type="button" class="button">${button.name}</button>`)
      .click(() => {
        button.callback?.();
        // destroy modal dialog after callback, see #528
        $(element).remove();
      })
      .appendTo($("footer .level-item", element));
  }

  element.on("keydown", (e: JQuery.TriggeredEvent) => {
    const key = (e.originalEvent as KeyboardEvent | undefined)?.key;
    if (key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (key !== "Tab") return;
    const focusable = element
      .find("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")
      .filter(":visible")
      .toArray() as HTMLElement[];
    if (focusable.length === 0) {
      e.preventDefault();
      (element[0] as HTMLElement).focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // Add the element to the body
  element.appendTo("body");
  const firstButton = element.find("footer .button").first();
  (firstButton.length ? firstButton[0] : (element[0] as HTMLElement)).focus();
}
