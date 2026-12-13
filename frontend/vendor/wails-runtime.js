/*
 _     __     _ __
| |  / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
/**
 * True when running inside a browser/webview with a DOM available.
 * False under server-side rendering (e.g. `next build` prerendering),
 * where application code may import the runtime module even though no
 * Wails APIs can actually be used (#4679). Modules must not touch
 * `window`/`document` at import time except behind this guard.
 */
const hasDOM = typeof window !== "undefined" && typeof document !== "undefined";

// Source: https://github.com/ai/nanoid
// The MIT License (MIT)
//
// Copyright 2017 Andrey Sitnik <andrey@sitnik.ru>
//
// Permission is hereby granted, free of charge, to any person obtaining a copy of
// this software and associated documentation files (the "Software"), to deal in
// the Software without restriction, including without limitation the rights to
// use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
// the Software, and to permit persons to whom the Software is furnished to do so,
//     subject to the following conditions:
//
//     The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
//     THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
// FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
// IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
// CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
// This alphabet uses `A-Za-z0-9_-` symbols.
// The order of characters is optimized for better gzip and brotli compression.
// References to the same file (works both for gzip and brotli):
// `'use`, `andom`, and `rict'`
// References to the brotli default dictionary:
// `-26T`, `1983`, `40px`, `75px`, `bush`, `jack`, `mind`, `very`, and `wolf`
const urlAlphabet = 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict';
// MODIFIED FOR WAILS: the upstream implementation draws from Math.random(),
// which is not a cryptographic source. These ids are used for the runtime
// client id, binding call ids, chunk ids, and desktop stream session ids. They
// are correlation identifiers rather than authentication capabilities, but a
// stronger source makes accidental collisions negligible even across many
// concurrently loaded runtimes. The alphabet is 64 characters, so masking a
// random byte with 63 is uniform — no rejection sampling needed.
function nanoid(size = 21) {
    const source = typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function"
        ? crypto
        : null;
    if (source) {
        const bytes = new Uint8Array(size);
        source.getRandomValues(bytes);
        let id = '';
        for (let i = 0; i < size; i++) {
            id += urlAlphabet[bytes[i] & 63];
        }
        return id;
    }
    // Fallback for environments without Web Crypto (very old engines, some
    // server-side rendering contexts). Ids remain unique but not unguessable.
    let id = '';
    let i = size | 0;
    while (i--) {
        id += urlAlphabet[(Math.random() * 64) | 0];
    }
    return id;
}

/*
 _     __     _ __
| |  / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
var _a$1;
// Resolved lazily: window does not exist when the module is imported during
// server-side rendering (#4679), and nothing can call the runtime there.
function runtimeURL() {
    return window.location.origin + "/wails/runtime";
}
// Stay under WebView2's ~2MB request body buffering limit in WebResourceRequested.
const CHUNK_THRESHOLD$1 = 512 * 1024;
/**
 * Exception class that will be thrown in case the bound method returns an error.
 * The value of the {@link RuntimeError#name} property is "RuntimeError".
 */
class RuntimeError extends Error {
    /**
     * Constructs a new RuntimeError instance.
     * @param message - The error message.
     * @param options - Options to be forwarded to the Error constructor.
     */
    constructor(message, options) {
        super(message, options);
        this.name = "RuntimeError";
    }
}
// Object Names
const objectNames = Object.freeze({
    Call: 0,
    Clipboard: 1,
    Application: 2,
    Events: 3,
    ContextMenu: 4,
    Dialog: 5,
    Window: 6,
    Screens: 7,
    System: 8,
    Browser: 9,
    CancelCall: 10,
    IOS: 11,
    Android: 12,
});
let clientId = nanoid();
/**
 * Custom transport implementation (can be set by user)
 */
let customTransport = null;
/**
 * Set a custom transport for all Wails runtime calls.
 * This allows you to replace the default HTTP fetch transport with
 * WebSockets, custom protocols, or any other mechanism.
 *
 * @param transport - Your custom transport implementation
 *
 * @example
 * ```typescript
 * import { setTransport } from '/wails/runtime.js';
 *
 * const wsTransport = {
 *   call: async (objectID, method, windowName, args) => {
 *     // Your WebSocket implementation
 *   }
 * };
 *
 * setTransport(wsTransport);
 * ```
 */
function setTransport(transport) {
    customTransport = transport;
}
/**
 * Get the current transport (useful for extending/wrapping)
 */
function getTransport() {
    return customTransport;
}
/**
 * Creates a new runtime caller with specified ID.
 *
 * @param object - The object to invoke the method on.
 * @param windowName - The name of the window.
 * @return The new runtime caller function.
 */
function newRuntimeCaller(object, windowName = '') {
    return function (method, args = null) {
        return runtimeCallWithID(object, method, windowName, args);
    };
}
async function runtimeCallWithID(objectID, method, windowName, args) {
    var _a, _b;
    // Use custom transport if available
    if (customTransport) {
        return customTransport.call(objectID, method, windowName, args);
    }
    // Default HTTP fetch transport
    let url = new URL(runtimeURL());
    let body = {
        object: objectID,
        method
    };
    if (args !== null && args !== undefined) {
        body.args = args;
    }
    let headers = {
        ["x-wails-client-id"]: clientId,
        ["Content-Type"]: "application/json"
    };
    if (windowName) {
        headers["x-wails-window-name"] = windowName;
    }
    const bodyStr = JSON.stringify(body);
    let response;
    if (bodyStr.length > CHUNK_THRESHOLD$1) {
        response = await sendChunked(url, headers, bodyStr);
    }
    else {
        response = await fetch(url, { method: 'POST', headers, body: bodyStr });
    }
    if (!response.ok) {
        const ct = response.headers.get("Content-Type");
        if (ct === null || ct === void 0 ? void 0 : ct.includes("application/json")) {
            const json = await response.json();
            let err;
            switch (json.kind) {
                case "ReferenceError":
                    err = new ReferenceError(json.message);
                    break;
                case "TypeError":
                    err = new TypeError(json.message);
                    break;
                case "RuntimeError":
                    err = new RuntimeError(json.message);
                    break;
                default: err = new Error(json.message);
            }
            err.cause = json.cause;
            throw err;
        }
        throw new Error(await response.text());
    }
    if (((_b = (_a = response.headers.get("Content-Type")) === null || _a === void 0 ? void 0 : _a.indexOf("application/json")) !== null && _b !== void 0 ? _b : -1) !== -1) {
        return response.json();
    }
    else {
        return response.text();
    }
}
// sendChunked splits a large serialised request body into CHUNK_THRESHOLD-sized
// byte chunks and sends them serially.  Encoding to UTF-8 bytes before slicing
// prevents corruption of non-BMP characters (surrogate pairs) that would occur
// when splitting at JavaScript string indices.  The Go transport assembles the
// raw bytes before processing.  Only the final chunk's response carries the RPC result.
async function sendChunked(url, headers, bodyStr) {
    const chunkId = nanoid();
    const bodyBytes = new TextEncoder().encode(bodyStr);
    const totalChunks = Math.ceil(bodyBytes.length / CHUNK_THRESHOLD$1);
    for (let i = 0; i < totalChunks - 1; i++) {
        const chunk = bodyBytes.subarray(i * CHUNK_THRESHOLD$1, (i + 1) * CHUNK_THRESHOLD$1);
        const resp = await fetch(url, {
            method: 'POST',
            headers: Object.assign(Object.assign({}, headers), { 'x-wails-chunk-id': chunkId, 'x-wails-chunk-index': String(i), 'x-wails-chunk-total': String(totalChunks) }),
            body: chunk,
        });
        if (!resp.ok) {
            throw new Error(await resp.text());
        }
    }
    return fetch(url, {
        method: 'POST',
        headers: Object.assign(Object.assign({}, headers), { 'x-wails-chunk-id': chunkId, 'x-wails-chunk-index': String(totalChunks - 1), 'x-wails-chunk-total': String(totalChunks) }),
        body: bodyBytes.subarray((totalChunks - 1) * CHUNK_THRESHOLD$1),
    });
}
const androidBridge = hasDOM &&
    typeof ((_a$1 = window.wails) === null || _a$1 === void 0 ? void 0 : _a$1.invokeAsync) === "function" ? window.wails : null;
if (androidBridge) {
    const pending = new Map();
    window._wailsAndroidCallback = (id, response, error) => {
        var _a;
        const promise = pending.get(id);
        if (!promise)
            return;
        pending.delete(id);
        if (error) {
            promise.reject(new Error(error));
            return;
        }
        try {
            const envelope = JSON.parse(response !== null && response !== void 0 ? response : "{}");
            if (!envelope.ok) {
                promise.reject(new Error((_a = envelope.error) !== null && _a !== void 0 ? _a : "unknown runtime call error"));
                return;
            }
            promise.resolve("text" in envelope ? envelope.text : envelope.data);
        }
        catch (e) {
            promise.reject(e);
        }
    };
    customTransport = {
        call(objectID, method, windowName, args) {
            return new Promise((resolve, reject) => {
                const id = nanoid();
                pending.set(id, { resolve, reject });
                try {
                    androidBridge.invokeAsync(id, JSON.stringify({
                        object: objectID,
                        method: method,
                        windowName: windowName,
                        args: args !== null && args !== void 0 ? args : null,
                        clientId: clientId,
                    }));
                }
                catch (e) {
                    // Don't leak the pending entry if dispatch throws synchronously
                    pending.delete(id);
                    reject(e);
                }
            });
        },
    };
}

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
const call$a = newRuntimeCaller(objectNames.System);
const SystemIsDarkMode = 0;
const SystemEnvironment = 1;
const SystemCapabilities = 2;
const _invoke = (function () {
    var _a, _b, _c, _d, _e, _f;
    try {
        // Windows WebView2
        if ((_b = (_a = window.chrome) === null || _a === void 0 ? void 0 : _a.webview) === null || _b === void 0 ? void 0 : _b.postMessage) {
            return window.chrome.webview.postMessage.bind(window.chrome.webview);
        }
        // macOS/iOS WKWebView
        else if ((_e = (_d = (_c = window.webkit) === null || _c === void 0 ? void 0 : _c.messageHandlers) === null || _d === void 0 ? void 0 : _d['external']) === null || _e === void 0 ? void 0 : _e.postMessage) {
            return window.webkit.messageHandlers['external'].postMessage.bind(window.webkit.messageHandlers['external']);
        }
        // Android WebView - uses addJavascriptInterface which exposes window.wails.invoke
        else if ((_f = window.wails) === null || _f === void 0 ? void 0 : _f.invoke) {
            const bridge = window.wails;
            return (msg) => bridge.invoke(typeof msg === 'string' ? msg : JSON.stringify(msg));
        }
    }
    catch (e) { }
    console.warn('\n%c⚠️ Browser Environment Detected %c\n\n%cOnly UI previews are available in the browser. For full functionality, please run the application in desktop mode.\nMore information at: https://v3.wails.io/learn/build/#using-a-browser-for-development\n', 'background: #ffffff; color: #000000; font-weight: bold; padding: 4px 8px; border-radius: 4px; border: 2px solid #000000;', 'background: transparent;', 'color: #ffffff; font-style: italic; font-weight: bold;');
    return null;
})();
function invoke(msg) {
    _invoke === null || _invoke === void 0 ? void 0 : _invoke(msg);
}
/**
 * Retrieves the system dark mode status.
 *
 * @returns A promise that resolves to a boolean value indicating if the system is in dark mode.
 */
function IsDarkMode() {
    return call$a(SystemIsDarkMode);
}
/**
 * Fetches the capabilities of the application from the server.
 *
 * @returns A promise that resolves to an object containing the capabilities.
 */
async function Capabilities() {
    return call$a(SystemCapabilities);
}
/**
 * Retrieves environment details.
 *
 * @returns A promise that resolves to an object containing OS and system architecture.
 */
function Environment() {
    return call$a(SystemEnvironment);
}
/**
 * Checks if the current operating system is Windows.
 *
 * @return True if the operating system is Windows, otherwise false.
 */
function IsWindows() {
    var _a, _b;
    return ((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.OS) === "windows";
}
/**
 * Checks if the current operating system is Linux.
 *
 * @returns Returns true if the current operating system is Linux, false otherwise.
 */
function IsLinux() {
    var _a, _b;
    return ((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.OS) === "linux";
}
/**
 * Checks if the current environment is a macOS operating system.
 *
 * @returns True if the environment is macOS, false otherwise.
 */
function IsMac() {
    var _a, _b;
    return ((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.OS) === "darwin";
}
/**
 * Checks if the current operating system is iOS.
 *
 * @returns True if the operating system is iOS, otherwise false.
 */
function IsIOS() {
    var _a, _b;
    return ((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.OS) === "ios";
}
/**
 * Checks if the current operating system is Android.
 *
 * @returns True if the operating system is Android, otherwise false.
 */
function IsAndroid() {
    var _a, _b;
    return ((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.OS) === "android";
}
/**
 * Checks if the app is running on a mobile OS (iOS or Android).
 *
 * @returns True on iOS or Android, otherwise false.
 */
function IsMobile() {
    return IsIOS() || IsAndroid();
}
/**
 * Checks if the app is running on a desktop OS (macOS, Windows or Linux).
 *
 * @returns True on macOS, Windows or Linux, otherwise false.
 */
function IsDesktop() {
    return IsMac() || IsWindows() || IsLinux();
}
/**
 * Checks if the current environment architecture is AMD64.
 *
 * @returns True if the current environment architecture is AMD64, false otherwise.
 */
function IsAMD64() {
    var _a, _b;
    return ((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.Arch) === "amd64";
}
/**
 * Checks if the current architecture is ARM.
 *
 * @returns True if the current architecture is ARM, false otherwise.
 */
function IsARM() {
    var _a, _b;
    return ((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.Arch) === "arm";
}
/**
 * Checks if the current environment is ARM64 architecture.
 *
 * @returns Returns true if the environment is ARM64 architecture, otherwise returns false.
 */
function IsARM64() {
    var _a, _b;
    return ((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.Arch) === "arm64";
}
/**
 * Reports whether the app is being run in debug mode.
 *
 * @returns True if the app is being run in debug mode.
 */
function IsDebug() {
    var _a, _b;
    return Boolean((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.Debug);
}

const system = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    Capabilities,
    Environment,
    IsAMD64,
    IsARM,
    IsARM64,
    IsAndroid,
    IsDarkMode,
    IsDebug,
    IsDesktop,
    IsIOS,
    IsLinux,
    IsMac,
    IsMobile,
    IsWindows,
    invoke
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _     __     _ __
| |  / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
/**
 * Logs a message to the console with custom formatting.
 *
 * @param message - The message to be logged.
 */
/**
 * Checks whether the webview supports the {@link MouseEvent#buttons} property.
 * Looking at you macOS High Sierra!
 */
function canTrackButtons() {
    return (new MouseEvent('mousedown')).buttons === 0;
}
/**
 * Checks whether the browser supports removing listeners by triggering an AbortSignal
 * (see https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener#signal).
 */
function canAbortListeners() {
    if (!EventTarget || !AbortSignal || !AbortController)
        return false;
    let result = true;
    const target = new EventTarget();
    const controller = new AbortController();
    target.addEventListener('test', () => { result = false; }, { signal: controller.signal });
    controller.abort();
    target.dispatchEvent(new CustomEvent('test'));
    return result;
}
/**
 * Resolves the closest HTMLElement ancestor of an event's target.
 */
function eventTarget(event) {
    var _a;
    if (event.target instanceof HTMLElement) {
        return event.target;
    }
    else if (!(event.target instanceof HTMLElement) && event.target instanceof Node) {
        return (_a = event.target.parentElement) !== null && _a !== void 0 ? _a : document.body;
    }
    else {
        return document.body;
    }
}
/***
 This technique for proper load detection is taken from HTMX:

 BSD 2-Clause License

 Copyright (c) 2020, Big Sky Software
 All rights reserved.

 Redistribution and use in source and binary forms, with or without
 modification, are permitted provided that the following conditions are met:

 1. Redistributions of source code must retain the above copyright notice, this
 list of conditions and the following disclaimer.

 2. Redistributions in binary form must reproduce the above copyright notice,
 this list of conditions and the following disclaimer in the documentation
 and/or other materials provided with the distribution.

 THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
 FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
 DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
 SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
 CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
 OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
 OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

 ***/
let isReady = false;
if (hasDOM) {
    document.addEventListener('DOMContentLoaded', () => { isReady = true; });
}
function whenReady(callback) {
    if (isReady || document.readyState === 'complete') {
        callback();
    }
    else {
        document.addEventListener('DOMContentLoaded', callback);
    }
}

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
if (hasDOM) {
    window.addEventListener('contextmenu', contextMenuHandler);
}
const call$9 = newRuntimeCaller(objectNames.ContextMenu);
const ContextMenuOpen = 0;
function openContextMenu(id, x, y, data) {
    void call$9(ContextMenuOpen, { id, x, y, data });
}
function contextMenuHandler(event) {
    const target = eventTarget(event);
    // Check for custom context menu
    const customContextMenu = window.getComputedStyle(target).getPropertyValue("--custom-contextmenu").trim();
    if (customContextMenu) {
        event.preventDefault();
        const data = window.getComputedStyle(target).getPropertyValue("--custom-contextmenu-data");
        openContextMenu(customContextMenu, event.clientX, event.clientY, data);
    }
    else {
        processDefaultContextMenu(event, target);
    }
}
/*
--default-contextmenu: auto; (default) will show the default context menu if contentEditable is true OR text has been selected OR element is input or textarea
--default-contextmenu: show; will always show the default context menu
--default-contextmenu: hide; will always hide the default context menu

This rule is inherited like normal CSS rules, so nesting works as expected
*/
function processDefaultContextMenu(event, target) {
    // Debug builds always show the menu
    if (IsDebug()) {
        return;
    }
    // Process default context menu
    switch (window.getComputedStyle(target).getPropertyValue("--default-contextmenu").trim()) {
        case 'show':
            return;
        case 'hide':
            event.preventDefault();
            return;
    }
    // Check if contentEditable is true
    if (target.isContentEditable) {
        return;
    }
    // Check if text has been selected
    const selection = window.getSelection();
    const hasSelection = selection && selection.toString().length > 0;
    if (hasSelection) {
        for (let i = 0; i < selection.rangeCount; i++) {
            const range = selection.getRangeAt(i);
            const rects = range.getClientRects();
            for (let j = 0; j < rects.length; j++) {
                const rect = rects[j];
                if (document.elementFromPoint(rect.left, rect.top) === target) {
                    return;
                }
            }
        }
    }
    // Check if tag is input or textarea.
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        if (hasSelection || (!target.readOnly && !target.disabled)) {
            return;
        }
    }
    // hide default context menu
    event.preventDefault();
}

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
/**
 * Retrieves the value associated with the specified key from the flag map.
 *
 * @param key - The key to retrieve the value for.
 * @return The value associated with the specified key.
 */
function GetFlag(key) {
    try {
        return window._wails.flags[key];
    }
    catch (e) {
        throw new Error("Unable to retrieve flag '" + key + "': " + e, { cause: e });
    }
}

const flags = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    GetFlag
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
// Setup
let canDrag = false;
let dragging = false;
let resizable = false;
let canResize = false;
let resizing = false;
let resizeEdge = "";
let defaultCursor = "auto";
let buttons = 0;
let buttonsTracked = false;
if (hasDOM) {
    buttonsTracked = canTrackButtons();
    window._wails = window._wails || {};
    window._wails.setResizable = (value) => {
        resizable = value;
        if (!resizable) {
            // Stop resizing if in progress.
            canResize = resizing = false;
            setResize();
        }
    };
}
// Defer attaching mouse listeners until we know we're not on mobile.
let dragInitDone = false;
function isMobile() {
    var _a, _b;
    const os = (_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.environment) === null || _b === void 0 ? void 0 : _b.OS;
    if (os === "ios" || os === "android")
        return true;
    // Fallback heuristic if environment not yet set
    const ua = navigator.userAgent || navigator.vendor || window.opera || "";
    return /android|iphone|ipad|ipod|iemobile|wpdesktop/i.test(ua);
}
function tryInitDragHandlers() {
    if (dragInitDone)
        return;
    if (isMobile())
        return;
    window.addEventListener('mousedown', update, { capture: true });
    window.addEventListener('mousemove', update, { capture: true });
    window.addEventListener('mouseup', update, { capture: true });
    for (const ev of ['click', 'contextmenu', 'dblclick']) {
        window.addEventListener(ev, suppressEvent, { capture: true });
    }
    dragInitDone = true;
}
if (hasDOM) {
    // Attempt immediate init (in case environment already present)
    tryInitDragHandlers();
    // Also attempt on DOM ready
    document.addEventListener('DOMContentLoaded', tryInitDragHandlers, { once: true });
    // As a last resort, poll for environment for a short period
    let dragEnvPolls = 0;
    const dragEnvPoll = window.setInterval(() => {
        if (dragInitDone) {
            window.clearInterval(dragEnvPoll);
            return;
        }
        tryInitDragHandlers();
        if (++dragEnvPolls > 100) {
            window.clearInterval(dragEnvPoll);
        }
    }, 50);
}
function suppressEvent(event) {
    if (event.type === "dblclick"
        && IsMac()
        && window === window.top
        && isDraggableEvent(event)) {
        event.stopImmediatePropagation();
        event.stopPropagation();
        event.preventDefault();
        invoke("wails:drag:doubleclick");
        return;
    }
    // Suppress click events while resizing or dragging.
    if (dragging || resizing) {
        event.stopImmediatePropagation();
        event.stopPropagation();
        event.preventDefault();
    }
}
function isDraggableEvent(event) {
    const target = eventTarget(event);
    const style = window.getComputedStyle(target);
    return (style.getPropertyValue("--wails-draggable").trim() === "drag"
        && event.offsetX >= 0
        && event.offsetX < target.clientWidth
        && event.offsetY >= 0
        && event.offsetY < target.clientHeight);
}
// Use constants to avoid comparing strings multiple times.
const MouseDown = 0;
const MouseUp = 1;
const MouseMove = 2;
function update(event) {
    // Windows suppresses mouse events at the end of dragging or resizing,
    // so we need to be smart and synthesize button events.
    let eventType, eventButtons = event.buttons;
    switch (event.type) {
        case 'mousedown':
            eventType = MouseDown;
            if (!buttonsTracked) {
                eventButtons = buttons | (1 << event.button);
            }
            break;
        case 'mouseup':
            eventType = MouseUp;
            if (!buttonsTracked) {
                eventButtons = buttons & ~(1 << event.button);
            }
            break;
        default:
            eventType = MouseMove;
            if (!buttonsTracked) {
                eventButtons = buttons;
            }
            break;
    }
    let released = buttons & ~eventButtons;
    let pressed = eventButtons & ~buttons;
    buttons = eventButtons;
    // Synthesize a release-press sequence if we detect a press of an already pressed button.
    if (eventType === MouseDown && !(pressed & event.button)) {
        released |= (1 << event.button);
        pressed |= (1 << event.button);
    }
    // Suppress all button events during dragging and resizing,
    // unless this is a mouseup event that is ending a drag action.
    if (eventType !== MouseMove // Fast path for mousemove
        && resizing
        || (dragging
            && (eventType === MouseDown
                || event.button !== 0))) {
        event.stopImmediatePropagation();
        event.stopPropagation();
        event.preventDefault();
    }
    // Handle releases
    if (released & 1) {
        primaryUp();
    }
    // Handle presses
    if (pressed & 1) {
        primaryDown(event);
    }
    // Handle mousemove
    if (eventType === MouseMove) {
        onMouseMove(event);
    }
}
function primaryDown(event) {
    // Reset readiness state.
    canDrag = false;
    canResize = false;
    // Ignore repeated clicks on macOS and Linux.
    if (!IsWindows()) {
        if (event.type === 'mousedown' && event.button === 0 && event.detail !== 1) {
            return;
        }
    }
    if (resizeEdge) {
        // Do not arm edge resize from synthesized presses observed on move/up:
        // entering the window with the primary button already held should not
        // steal another gesture into a resize.
        if (event.type !== 'mousedown') {
            return;
        }
        // Ready to resize if the primary button was pressed for the first time.
        canResize = true;
        // Do not start drag operations when on resize edges.
        return;
    }
    // Retrieve target element
    // Ready to drag if the primary button was pressed for the first time on a draggable element.
    // Ignore clicks on the scrollbar.
    canDrag = isDraggableEvent(event);
}
function primaryUp(event) {
    // Stop dragging and resizing.
    canDrag = false;
    dragging = false;
    canResize = false;
    resizing = false;
}
const cursorForEdge = Object.freeze({
    "se-resize": "nwse-resize",
    "sw-resize": "nesw-resize",
    "nw-resize": "nwse-resize",
    "ne-resize": "nesw-resize",
    "w-resize": "ew-resize",
    "n-resize": "ns-resize",
    "s-resize": "ns-resize",
    "e-resize": "ew-resize",
});
function setResize(edge) {
    if (edge) {
        if (!resizeEdge) {
            defaultCursor = document.body.style.cursor;
        }
        document.body.style.cursor = cursorForEdge[edge];
    }
    else if (!edge && resizeEdge) {
        document.body.style.cursor = defaultCursor;
    }
    resizeEdge = edge || "";
}
function onMouseMove(event) {
    if (canResize && resizeEdge) {
        // Start resizing.
        resizing = true;
        invoke("wails:resize:" + resizeEdge);
    }
    else if (canDrag) {
        // Start dragging.
        dragging = true;
        invoke("wails:drag");
    }
    if (dragging || resizing) {
        // Either drag or resize is ongoing,
        // reset readiness and stop processing.
        canDrag = canResize = false;
        return;
    }
    if (!resizable || (!IsWindows() && !(IsLinux() && GetFlag("frameless")))) {
        if (resizeEdge) {
            setResize();
        }
        return;
    }
    const resizeHandleHeight = GetFlag("system.resizeHandleHeight") || 5;
    const resizeHandleWidth = GetFlag("system.resizeHandleWidth") || 5;
    // Extra pixels for the corner areas.
    const cornerExtra = GetFlag("resizeCornerExtra") || 10;
    // When a scrollbar is present at the window edge it consumes mouse events in that strip.
    // Shift the effective content edge inward so the resize zone sits just before the scrollbar.
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    const scrollbarHeight = Math.max(0, window.innerHeight - document.documentElement.clientHeight);
    const rightContentEdge = window.innerWidth - scrollbarWidth;
    const bottomContentEdge = window.innerHeight - scrollbarHeight;
    const rightBorder = event.clientX < rightContentEdge && (rightContentEdge - event.clientX) < resizeHandleWidth;
    const leftBorder = event.clientX < resizeHandleWidth;
    const topBorder = event.clientY < resizeHandleHeight;
    const bottomBorder = event.clientY < bottomContentEdge && (bottomContentEdge - event.clientY) < resizeHandleHeight;
    // Adjust for corner areas.
    const rightCorner = event.clientX < rightContentEdge && (rightContentEdge - event.clientX) < (resizeHandleWidth + cornerExtra);
    const leftCorner = event.clientX < (resizeHandleWidth + cornerExtra);
    const topCorner = event.clientY < (resizeHandleHeight + cornerExtra);
    const bottomCorner = event.clientY < bottomContentEdge && (bottomContentEdge - event.clientY) < (resizeHandleHeight + cornerExtra);
    if (!leftCorner && !topCorner && !bottomCorner && !rightCorner) {
        // Optimisation: out of all corner areas implies out of borders.
        setResize();
    }
    // Detect corners.
    else if (rightCorner && bottomCorner)
        setResize("se-resize");
    else if (leftCorner && bottomCorner)
        setResize("sw-resize");
    else if (leftCorner && topCorner)
        setResize("nw-resize");
    else if (topCorner && rightCorner)
        setResize("ne-resize");
    // Detect borders.
    else if (leftBorder)
        setResize("w-resize");
    else if (topBorder)
        setResize("n-resize");
    else if (bottomBorder)
        setResize("s-resize");
    else if (rightBorder)
        setResize("e-resize");
    // Out of border area.
    else
        setResize();
}

/*
 _     __    _ __
| |   / /___(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
/*
--wails-non-client-region: caption;  marks an area that can drag the window
--wails-non-client-region: minimize; marks a custom minimize button
--wails-non-client-region: maximize; marks a custom maximize button
--wails-non-client-region: close;    marks a custom close button
*/
const regionProperty = "--wails-non-client-region";
const runtimeConfigReadyEvent = "wails:runtime-config-ready";
const validRegions = new Set(["caption", "minimize", "maximize", "close"]);
// Setup
if (hasDOM) {
    window._wails = window._wails || {};
}
let updatePending = false;
let lastPayload = "";
let observedElements = new Set();
let resizeObserver;
let trackingStarted = false;
function normaliseRegionKind(value) {
    const region = value.trim().toLowerCase();
    if (validRegions.has(region)) {
        return region;
    }
    return undefined;
}
function nonClientRegionForElement(element) {
    if (!(element instanceof HTMLElement)) {
        return undefined;
    }
    const style = window.getComputedStyle(element);
    const region = normaliseRegionKind(style.getPropertyValue(regionProperty));
    if (!region) {
        return undefined;
    }
    const parent = element.parentElement;
    if (parent) {
        const parentStyle = window.getComputedStyle(parent);
        // The CSS property is inherited. Only report the outermost element for
        // each contiguous region so native hit testing sees stable rectangles.
        if (normaliseRegionKind(parentStyle.getPropertyValue(regionProperty)) === region) {
            return undefined;
        }
    }
    return region;
}
function isVisible(element) {
    const style = window.getComputedStyle(element);
    return style.display !== "none" &&
        style.visibility !== "hidden" &&
        style.contentVisibility !== "hidden";
}
function elementRegion(element) {
    if (!(element instanceof HTMLElement)) {
        return undefined;
    }
    const kind = nonClientRegionForElement(element);
    if (!kind || !isVisible(element)) {
        return undefined;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
        return undefined;
    }
    // Native hit testing runs in physical pixels, while DOM geometry is in CSS pixels.
    const scale = window.devicePixelRatio || 1;
    const left = Math.floor(rect.left * scale);
    const top = Math.floor(rect.top * scale);
    const right = Math.ceil(rect.right * scale);
    const bottom = Math.ceil(rect.bottom * scale);
    if (right <= left || bottom <= top) {
        return undefined;
    }
    return { kind, left, top, right, bottom };
}
function regionElements() {
    const elements = [];
    if (document.documentElement) {
        elements.push(document.documentElement);
    }
    if (document.body) {
        elements.push(document.body);
        // Append via a loop: spreading a huge NodeList into push() overflows
        // the engine's argument limit on very large documents.
        for (const element of document.body.querySelectorAll("*")) {
            elements.push(element);
        }
    }
    return elements;
}
function observeRegionElements(elements) {
    if (typeof ResizeObserver === "undefined") {
        return;
    }
    // Track size changes only for active region elements. DOM structure and style
    // changes are covered by MutationObserver in startNonClientRegionTracking().
    resizeObserver !== null && resizeObserver !== void 0 ? resizeObserver : (resizeObserver = new ResizeObserver(scheduleUpdate));
    const nextElements = new Set(elements);
    for (const element of observedElements) {
        if (!nextElements.has(element)) {
            resizeObserver.unobserve(element);
        }
    }
    for (const element of nextElements) {
        if (!observedElements.has(element)) {
            resizeObserver.observe(element);
        }
    }
    observedElements = nextElements;
}
function updateNonClientRegions() {
    updatePending = false;
    const elements = regionElements();
    const regions = [];
    const activeElements = [];
    for (const element of elements) {
        const region = elementRegion(element);
        if (region) {
            regions.push(region);
            activeElements.push(element);
        }
    }
    observeRegionElements(activeElements);
    const payload = JSON.stringify({ version: 1, regions });
    if (payload === lastPayload) {
        // Avoid sending duplicate native messages during resize or style churn.
        return;
    }
    lastPayload = payload;
    invoke("wails:non-client-region:" + payload);
}
function scheduleUpdate() {
    if (updatePending) {
        return;
    }
    // Batch region updates to animation frames so layout is measured once per frame.
    updatePending = true;
    window.requestAnimationFrame(updateNonClientRegions);
}
function startNonClientRegionTracking() {
    var _a, _b;
    if (trackingStarted) {
        return;
    }
    trackingStarted = true;
    // Send an initial empty or populated region list once the DOM is ready.
    scheduleUpdate();
    const mutationObserver = new MutationObserver(scheduleUpdate);
    mutationObserver.observe(document.documentElement, {
        attributes: true,
        childList: true,
        subtree: true,
    });
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("scroll", scheduleUpdate, true);
    (_a = window.visualViewport) === null || _a === void 0 ? void 0 : _a.addEventListener("resize", scheduleUpdate);
    (_b = window.visualViewport) === null || _b === void 0 ? void 0 : _b.addEventListener("scroll", scheduleUpdate);
}
function tryStartNonClientRegionTracking() {
    var _a, _b;
    const os = (_a = window._wails.environment) === null || _a === void 0 ? void 0 : _a.OS;
    if (os === undefined) {
        return false;
    }
    const enabled = (_b = window._wails.flags) === null || _b === void 0 ? void 0 : _b.nonClientRegionTracking;
    if (os === "windows") {
        if (enabled === true) {
            whenReady(startNonClientRegionTracking);
        }
        return true;
    }
    return true;
}
if (hasDOM && !tryStartNonClientRegionTracking()) {
    window.addEventListener(runtimeConfigReadyEvent, tryStartNonClientRegionTracking, { once: true });
}

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
const call$8 = newRuntimeCaller(objectNames.Application);
const HideMethod$1 = 0;
const ShowMethod$1 = 1;
const QuitMethod = 2;
/**
 * Hides a certain method by calling the HideMethod function.
 */
function Hide() {
    return call$8(HideMethod$1);
}
/**
 * Calls the ShowMethod and returns the result.
 */
function Show() {
    return call$8(ShowMethod$1);
}
/**
 * Calls the QuitMethod to terminate the program.
 */
function Quit() {
    return call$8(QuitMethod);
}

const application = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    Hide,
    Quit,
    Show
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
const call$7 = newRuntimeCaller(objectNames.Browser);
const BrowserOpenURL = 0;
/**
 * Open a browser window to the given URL.
 *
 * @param url - The URL to open
 */
function OpenURL(url) {
    return call$7(BrowserOpenURL, { url: url.toString() });
}

const browser = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    OpenURL
}, Symbol.toStringTag, { value: 'Module' }));

// Source: https://github.com/inspect-js/is-callable
// The MIT License (MIT)
//
// Copyright (c) 2015 Jordan Harband
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.
var fnToStr = Function.prototype.toString;
var reflectApply = typeof Reflect === 'object' && Reflect !== null && Reflect.apply;
var badArrayLike;
var isCallableMarker;
if (typeof reflectApply === 'function' && typeof Object.defineProperty === 'function') {
    try {
        badArrayLike = Object.defineProperty({}, 'length', {
            get: function () {
                throw isCallableMarker;
            }
        });
        isCallableMarker = {};
        // eslint-disable-next-line no-throw-literal
        reflectApply(function () { throw 42; }, null, badArrayLike);
    }
    catch (_) {
        if (_ !== isCallableMarker) {
            reflectApply = null;
        }
    }
}
else {
    reflectApply = null;
}
var constructorRegex = /^\s*class\b/;
var isES6ClassFn = function isES6ClassFunction(value) {
    try {
        var fnStr = fnToStr.call(value);
        return constructorRegex.test(fnStr);
    }
    catch (e) {
        return false; // not a function
    }
};
var tryFunctionObject = function tryFunctionToStr(value) {
    try {
        if (isES6ClassFn(value)) {
            return false;
        }
        fnToStr.call(value);
        return true;
    }
    catch (e) {
        return false;
    }
};
var toStr = Object.prototype.toString;
var objectClass = '[object Object]';
var fnClass = '[object Function]';
var genClass = '[object GeneratorFunction]';
var ddaClass = '[object HTMLAllCollection]'; // IE 11
var ddaClass2 = '[object HTML document.all class]';
var ddaClass3 = '[object HTMLCollection]'; // IE 9-10
var hasToStringTag = typeof Symbol === 'function' && !!Symbol.toStringTag; // better: use `has-tostringtag`
var isIE68 = !(0 in [,]); // eslint-disable-line no-sparse-arrays, comma-spacing
var isDDA = function isDocumentDotAll() { return false; };
if (typeof document === 'object') {
    // Firefox 3 canonicalizes DDA to undefined when it's not accessed directly
    var all = document.all;
    if (toStr.call(all) === toStr.call(document.all)) {
        isDDA = function isDocumentDotAll(value) {
            /* globals document: false */
            // in IE 6-8, typeof document.all is "object" and it's truthy
            if ((isIE68 || !value) && (typeof value === 'undefined' || typeof value === 'object')) {
                try {
                    var str = toStr.call(value);
                    return (str === ddaClass
                        || str === ddaClass2
                        || str === ddaClass3 // opera 12.16
                        || str === objectClass // IE 6-8
                    ) && value('') == null; // eslint-disable-line eqeqeq
                }
                catch (e) { /**/ }
            }
            return false;
        };
    }
}
function isCallableRefApply(value) {
    if (isDDA(value)) {
        return true;
    }
    if (!value) {
        return false;
    }
    if (typeof value !== 'function' && typeof value !== 'object') {
        return false;
    }
    try {
        reflectApply(value, null, badArrayLike);
    }
    catch (e) {
        if (e !== isCallableMarker) {
            return false;
        }
    }
    return !isES6ClassFn(value) && tryFunctionObject(value);
}
function isCallableNoRefApply(value) {
    if (isDDA(value)) {
        return true;
    }
    if (!value) {
        return false;
    }
    if (typeof value !== 'function' && typeof value !== 'object') {
        return false;
    }
    if (hasToStringTag) {
        return tryFunctionObject(value);
    }
    if (isES6ClassFn(value)) {
        return false;
    }
    var strClass = toStr.call(value);
    if (strClass !== fnClass && strClass !== genClass && !(/^\[object HTML/).test(strClass)) {
        return false;
    }
    return tryFunctionObject(value);
}
const isCallable = reflectApply ? isCallableRefApply : isCallableNoRefApply;

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
var _a;
/**
 * Exception class that will be used as rejection reason
 * in case a {@link CancellablePromise} is cancelled successfully.
 *
 * The value of the {@link name} property is the string `"CancelError"`.
 * The value of the {@link cause} property is the cause passed to the cancel method, if any.
 */
class CancelError extends Error {
    /**
     * Constructs a new `CancelError` instance.
     * @param message - The error message.
     * @param options - Options to be forwarded to the Error constructor.
     */
    constructor(message, options) {
        super(message, options);
        this.name = "CancelError";
    }
}
/**
 * Exception class that will be reported as an unhandled rejection
 * in case a {@link CancellablePromise} rejects after being cancelled,
 * or when the `oncancelled` callback throws or rejects.
 *
 * The value of the {@link name} property is the string `"CancelledRejectionError"`.
 * The value of the {@link cause} property is the reason the promise rejected with.
 *
 * Because the original promise was cancelled,
 * a wrapper promise will be passed to the unhandled rejection listener instead.
 * The {@link promise} property holds a reference to the original promise.
 */
class CancelledRejectionError extends Error {
    /**
     * Constructs a new `CancelledRejectionError` instance.
     * @param promise - The promise that caused the error originally.
     * @param reason - The rejection reason.
     * @param info - An optional informative message specifying the circumstances in which the error was thrown.
     *               Defaults to the string `"Unhandled rejection in cancelled promise."`.
     */
    constructor(promise, reason, info) {
        super((info !== null && info !== void 0 ? info : "Unhandled rejection in cancelled promise.") + " Reason: " + errorMessage(reason), { cause: reason });
        this.promise = promise;
        this.name = "CancelledRejectionError";
    }
}
// Private field names.
const barrierSym = Symbol("barrier");
const cancelImplSym = Symbol("cancelImpl");
const species = (_a = Symbol.species) !== null && _a !== void 0 ? _a : Symbol("speciesPolyfill");
/**
 * A promise with an attached method for cancelling long-running operations (see {@link CancellablePromise#cancel}).
 * Cancellation can optionally be bound to an {@link AbortSignal}
 * for better composability (see {@link CancellablePromise#cancelOn}).
 *
 * Cancelling a pending promise will result in an immediate rejection
 * with an instance of {@link CancelError} as reason,
 * but whoever started the promise will be responsible
 * for actually aborting the underlying operation.
 * To this purpose, the constructor and all chaining methods
 * accept optional cancellation callbacks.
 *
 * If a `CancellablePromise` still resolves after having been cancelled,
 * the result will be discarded. If it rejects, the reason
 * will be reported as an unhandled rejection,
 * wrapped in a {@link CancelledRejectionError} instance.
 * To facilitate the handling of cancellation requests,
 * cancelled `CancellablePromise`s will _not_ report unhandled `CancelError`s
 * whose `cause` field is the same as the one with which the current promise was cancelled.
 *
 * All usual promise methods are defined and return a `CancellablePromise`
 * whose cancel method will cancel the parent operation as well, propagating the cancellation reason
 * upwards through promise chains.
 * Conversely, cancelling a promise will not automatically cancel dependent promises downstream:
 * ```ts
 * let root = new CancellablePromise((resolve, reject) => { ... });
 * let child1 = root.then(() => { ... });
 * let child2 = child1.then(() => { ... });
 * let child3 = root.catch(() => { ... });
 * child1.cancel(); // Cancels child1 and root, but not child2 or child3
 * ```
 * Cancelling a promise that has already settled is safe and has no consequence.
 *
 * The `cancel` method returns a promise that _always fulfills_
 * after the whole chain has processed the cancel request
 * and all attached callbacks up to that moment have run.
 *
 * All ES2024 promise methods (static and instance) are defined on CancellablePromise,
 * but actual availability may vary with OS/webview version.
 *
 * In line with the proposal at https://github.com/tc39/proposal-rm-builtin-subclassing,
 * `CancellablePromise` does not support transparent subclassing.
 * Extenders should take care to provide their own method implementations.
 * This might be reconsidered in case the proposal is retired.
 *
 * CancellablePromise is a wrapper around the DOM Promise object
 * and is compliant with the [Promises/A+ specification](https://promisesaplus.com/)
 * (it passes the [compliance suite](https://github.com/promises-aplus/promises-tests))
 * if so is the underlying implementation.
 */
class CancellablePromise extends Promise {
    /**
     * Creates a new `CancellablePromise`.
     *
     * @param executor - A callback used to initialize the promise. This callback is passed two arguments:
     *                   a `resolve` callback used to resolve the promise with a value
     *                   or the result of another promise (possibly cancellable),
     *                   and a `reject` callback used to reject the promise with a provided reason or error.
     *                   If the value provided to the `resolve` callback is a thenable _and_ cancellable object
     *                   (it has a `then` _and_ a `cancel` method),
     *                   cancellation requests will be forwarded to that object and the oncancelled will not be invoked anymore.
     *                   If any one of the two callbacks is called _after_ the promise has been cancelled,
     *                   the provided values will be cancelled and resolved as usual,
     *                   but their results will be discarded.
     *                   However, if the resolution process ultimately ends up in a rejection
     *                   that is not due to cancellation, the rejection reason
     *                   will be wrapped in a {@link CancelledRejectionError}
     *                   and bubbled up as an unhandled rejection.
     * @param oncancelled - It is the caller's responsibility to ensure that any operation
     *                      started by the executor is properly halted upon cancellation.
     *                      This optional callback can be used to that purpose.
     *                      It will be called _synchronously_ with a cancellation cause
     *                      when cancellation is requested, _after_ the promise has already rejected
     *                      with a {@link CancelError}, but _before_
     *                      any {@link then}/{@link catch}/{@link finally} callback runs.
     *                      If the callback returns a thenable, the promise returned from {@link cancel}
     *                      will only fulfill after the former has settled.
     *                      Unhandled exceptions or rejections from the callback will be wrapped
     *                      in a {@link CancelledRejectionError} and bubbled up as unhandled rejections.
     *                      If the `resolve` callback is called before cancellation with a cancellable promise,
     *                      cancellation requests on this promise will be diverted to that promise,
     *                      and the original `oncancelled` callback will be discarded.
     */
    constructor(executor, oncancelled) {
        let resolve;
        let reject;
        super((res, rej) => { resolve = res; reject = rej; });
        if (this.constructor[species] !== Promise) {
            throw new TypeError("CancellablePromise does not support transparent subclassing. Please refrain from overriding the [Symbol.species] static property.");
        }
        let promise = {
            promise: this,
            resolve,
            reject,
            get oncancelled() { return oncancelled !== null && oncancelled !== void 0 ? oncancelled : null; },
            set oncancelled(cb) { oncancelled = cb !== null && cb !== void 0 ? cb : undefined; }
        };
        const state = {
            get root() { return state; },
            resolving: false,
            settled: false
        };
        // Setup cancellation system.
        void Object.defineProperties(this, {
            [barrierSym]: {
                configurable: false,
                enumerable: false,
                writable: true,
                value: null
            },
            [cancelImplSym]: {
                configurable: false,
                enumerable: false,
                writable: false,
                value: cancellerFor(promise, state)
            }
        });
        // Run the actual executor.
        const rejector = rejectorFor(promise, state);
        try {
            executor(resolverFor(promise, state), rejector);
        }
        catch (err) {
            if (state.resolving) {
                console.log("Unhandled exception in CancellablePromise executor.", err);
            }
            else {
                rejector(err);
            }
        }
    }
    /**
     * Cancels immediately the execution of the operation associated with this promise.
     * The promise rejects with a {@link CancelError} instance as reason,
     * with the {@link CancelError#cause} property set to the given argument, if any.
     *
     * Has no effect if called after the promise has already settled;
     * repeated calls in particular are safe, but only the first one
     * will set the cancellation cause.
     *
     * The `CancelError` exception _need not_ be handled explicitly _on the promises that are being cancelled:_
     * cancelling a promise with no attached rejection handler does not trigger an unhandled rejection event.
     * Therefore, the following idioms are all equally correct:
     * ```ts
     * new CancellablePromise((resolve, reject) => { ... }).cancel();
     * new CancellablePromise((resolve, reject) => { ... }).then(...).cancel();
     * new CancellablePromise((resolve, reject) => { ... }).then(...).catch(...).cancel();
     * ```
     * Whenever some cancelled promise in a chain rejects with a `CancelError`
     * with the same cancellation cause as itself, the error will be discarded silently.
     * However, the `CancelError` _will still be delivered_ to all attached rejection handlers
     * added by {@link then} and related methods:
     * ```ts
     * let cancellable = new CancellablePromise((resolve, reject) => { ... });
     * cancellable.then(() => { ... }).catch(console.log);
     * cancellable.cancel(); // A CancelError is printed to the console.
     * ```
     * If the `CancelError` is not handled downstream by the time it reaches
     * a _non-cancelled_ promise, it _will_ trigger an unhandled rejection event,
     * just like normal rejections would:
     * ```ts
     * let cancellable = new CancellablePromise((resolve, reject) => { ... });
     * let chained = cancellable.then(() => { ... }).then(() => { ... }); // No catch...
     * cancellable.cancel(); // Unhandled rejection event on chained!
     * ```
     * Therefore, it is important to either cancel whole promise chains from their tail,
     * as shown in the correct idioms above, or take care of handling errors everywhere.
     *
     * @returns A cancellable promise that _fulfills_ after the cancel callback (if any)
     * and all handlers attached up to the call to cancel have run.
     * If the cancel callback returns a thenable, the promise returned by `cancel`
     * will also wait for that thenable to settle.
     * This enables callers to wait for the cancelled operation to terminate
     * without being forced to handle potential errors at the call site.
     * ```ts
     * cancellable.cancel().then(() => {
     *     // Cleanup finished, it's safe to do something else.
     * }, (err) => {
     *     // Unreachable: the promise returned from cancel will never reject.
     * });
     * ```
     * Note that the returned promise will _not_ handle implicitly any rejection
     * that might have occurred already in the cancelled chain.
     * It will just track whether registered handlers have been executed or not.
     * Therefore, unhandled rejections will never be silently handled by calling cancel.
     */
    cancel(cause) {
        return new CancellablePromise((resolve) => {
            // INVARIANT: the result of this[cancelImplSym] and the barrier do not ever reject.
            // Unfortunately macOS High Sierra does not support Promise.allSettled.
            Promise.all([
                this[cancelImplSym](new CancelError("Promise cancelled.", { cause })),
                currentBarrier(this)
            ]).then(() => resolve(), () => resolve());
        });
    }
    /**
     * Binds promise cancellation to the abort event of the given {@link AbortSignal}.
     * If the signal has already aborted, the promise will be cancelled immediately.
     * When either condition is verified, the cancellation cause will be set
     * to the signal's abort reason (see {@link AbortSignal#reason}).
     *
     * Has no effect if called (or if the signal aborts) _after_ the promise has already settled.
     * Only the first signal to abort will set the cancellation cause.
     *
     * For more details about the cancellation process,
     * see {@link cancel} and the `CancellablePromise` constructor.
     *
     * This method enables `await`ing cancellable promises without having
     * to store them for future cancellation, e.g.:
     * ```ts
     * await longRunningOperation().cancelOn(signal);
     * ```
     * instead of:
     * ```ts
     * let promiseToBeCancelled = longRunningOperation();
     * await promiseToBeCancelled;
     * ```
     *
     * @returns This promise, for method chaining.
     */
    cancelOn(signal) {
        if (signal.aborted) {
            void this.cancel(signal.reason);
        }
        else {
            signal.addEventListener('abort', () => void this.cancel(signal.reason), { capture: true });
        }
        return this;
    }
    /**
     * Attaches callbacks for the resolution and/or rejection of the `CancellablePromise`.
     *
     * The optional `oncancelled` argument will be invoked when the returned promise is cancelled,
     * with the same semantics as the `oncancelled` argument of the constructor.
     * When the parent promise rejects or is cancelled, the `onrejected` callback will run,
     * _even after the returned promise has been cancelled:_
     * in that case, should it reject or throw, the reason will be wrapped
     * in a {@link CancelledRejectionError} and bubbled up as an unhandled rejection.
     *
     * @param onfulfilled The callback to execute when the Promise is resolved.
     * @param onrejected The callback to execute when the Promise is rejected.
     * @returns A `CancellablePromise` for the completion of whichever callback is executed.
     * The returned promise is hooked up to propagate cancellation requests up the chain, but not down:
     *
     *   - if the parent promise is cancelled, the `onrejected` handler will be invoked with a `CancelError`
     *     and the returned promise _will resolve regularly_ with its result;
     *   - conversely, if the returned promise is cancelled, _the parent promise is cancelled too;_
     *     the `onrejected` handler will still be invoked with the parent's `CancelError`,
     *     but its result will be discarded
     *     and the returned promise will reject with a `CancelError` as well.
     *
     * The promise returned from {@link cancel} will fulfill only after all attached handlers
     * up the entire promise chain have been run.
     *
     * If either callback returns a cancellable promise,
     * cancellation requests will be diverted to it,
     * and the specified `oncancelled` callback will be discarded.
     */
    then(onfulfilled, onrejected, oncancelled) {
        if (!(this instanceof CancellablePromise)) {
            throw new TypeError("CancellablePromise.prototype.then called on an invalid object.");
        }
        // NOTE: TypeScript's built-in type for then is broken,
        // as it allows specifying an arbitrary TResult1 != T even when onfulfilled is not a function.
        // We cannot fix it if we want to CancellablePromise to implement PromiseLike<T>.
        if (!isCallable(onfulfilled)) {
            onfulfilled = identity;
        }
        if (!isCallable(onrejected)) {
            onrejected = thrower;
        }
        if (onfulfilled === identity && onrejected == thrower) {
            // Shortcut for trivial arguments.
            return new CancellablePromise((resolve) => resolve(this));
        }
        const barrier = {};
        this[barrierSym] = barrier;
        return new CancellablePromise((resolve, reject) => {
            void super.then((value) => {
                var _a;
                if (this[barrierSym] === barrier) {
                    this[barrierSym] = null;
                }
                (_a = barrier.resolve) === null || _a === void 0 ? void 0 : _a.call(barrier);
                try {
                    resolve(onfulfilled(value));
                }
                catch (err) {
                    reject(err);
                }
            }, (reason) => {
                var _a;
                if (this[barrierSym] === barrier) {
                    this[barrierSym] = null;
                }
                (_a = barrier.resolve) === null || _a === void 0 ? void 0 : _a.call(barrier);
                try {
                    resolve(onrejected(reason));
                }
                catch (err) {
                    reject(err);
                }
            });
        }, async (cause) => {
            //cancelled = true;
            try {
                return oncancelled === null || oncancelled === void 0 ? void 0 : oncancelled(cause);
            }
            finally {
                await this.cancel(cause);
            }
        });
    }
    /**
     * Attaches a callback for only the rejection of the Promise.
     *
     * The optional `oncancelled` argument will be invoked when the returned promise is cancelled,
     * with the same semantics as the `oncancelled` argument of the constructor.
     * When the parent promise rejects or is cancelled, the `onrejected` callback will run,
     * _even after the returned promise has been cancelled:_
     * in that case, should it reject or throw, the reason will be wrapped
     * in a {@link CancelledRejectionError} and bubbled up as an unhandled rejection.
     *
     * It is equivalent to
     * ```ts
     * cancellablePromise.then(undefined, onrejected, oncancelled);
     * ```
     * and the same caveats apply.
     *
     * @returns A Promise for the completion of the callback.
     * Cancellation requests on the returned promise
     * will propagate up the chain to the parent promise,
     * but not in the other direction.
     *
     * The promise returned from {@link cancel} will fulfill only after all attached handlers
     * up the entire promise chain have been run.
     *
     * If `onrejected` returns a cancellable promise,
     * cancellation requests will be diverted to it,
     * and the specified `oncancelled` callback will be discarded.
     * See {@link then} for more details.
     */
    catch(onrejected, oncancelled) {
        return this.then(undefined, onrejected, oncancelled);
    }
    /**
     * Attaches a callback that is invoked when the CancellablePromise is settled (fulfilled or rejected). The
     * resolved value cannot be accessed or modified from the callback.
     * The returned promise will settle in the same state as the original one
     * after the provided callback has completed execution,
     * unless the callback throws or returns a rejecting promise,
     * in which case the returned promise will reject as well.
     *
     * The optional `oncancelled` argument will be invoked when the returned promise is cancelled,
     * with the same semantics as the `oncancelled` argument of the constructor.
     * Once the parent promise settles, the `onfinally` callback will run,
     * _even after the returned promise has been cancelled:_
     * in that case, should it reject or throw, the reason will be wrapped
     * in a {@link CancelledRejectionError} and bubbled up as an unhandled rejection.
     *
     * This method is implemented in terms of {@link then} and the same caveats apply.
     * It is polyfilled, hence available in every OS/webview version.
     *
     * @returns A Promise for the completion of the callback.
     * Cancellation requests on the returned promise
     * will propagate up the chain to the parent promise,
     * but not in the other direction.
     *
     * The promise returned from {@link cancel} will fulfill only after all attached handlers
     * up the entire promise chain have been run.
     *
     * If `onfinally` returns a cancellable promise,
     * cancellation requests will be diverted to it,
     * and the specified `oncancelled` callback will be discarded.
     * See {@link then} for more details.
     */
    finally(onfinally, oncancelled) {
        if (!(this instanceof CancellablePromise)) {
            throw new TypeError("CancellablePromise.prototype.finally called on an invalid object.");
        }
        if (!isCallable(onfinally)) {
            return this.then(onfinally, onfinally, oncancelled);
        }
        return this.then((value) => CancellablePromise.resolve(onfinally()).then(() => value), (reason) => CancellablePromise.resolve(onfinally()).then(() => { throw reason; }), oncancelled);
    }
    /**
     * We use the `[Symbol.species]` static property, if available,
     * to disable the built-in automatic subclassing features from {@link Promise}.
     * It is critical for performance reasons that extenders do not override this.
     * Once the proposal at https://github.com/tc39/proposal-rm-builtin-subclassing
     * is either accepted or retired, this implementation will have to be revised accordingly.
     *
     * @ignore
     * @internal
     */
    static get [species]() {
        return Promise;
    }
    static all(values) {
        let collected = Array.from(values);
        const promise = collected.length === 0
            ? CancellablePromise.resolve(collected)
            : new CancellablePromise((resolve, reject) => {
                void Promise.all(collected).then(resolve, reject);
            }, (cause) => cancelAll(promise, collected, cause));
        return promise;
    }
    static allSettled(values) {
        let collected = Array.from(values);
        const promise = collected.length === 0
            ? CancellablePromise.resolve(collected)
            : new CancellablePromise((resolve, reject) => {
                void Promise.allSettled(collected).then(resolve, reject);
            }, (cause) => cancelAll(promise, collected, cause));
        return promise;
    }
    static any(values) {
        let collected = Array.from(values);
        const promise = collected.length === 0
            ? CancellablePromise.resolve(collected)
            : new CancellablePromise((resolve, reject) => {
                void Promise.any(collected).then(resolve, reject);
            }, (cause) => cancelAll(promise, collected, cause));
        return promise;
    }
    static race(values) {
        let collected = Array.from(values);
        const promise = new CancellablePromise((resolve, reject) => {
            void Promise.race(collected).then(resolve, reject);
        }, (cause) => cancelAll(promise, collected, cause));
        return promise;
    }
    /**
     * Creates a new cancelled CancellablePromise for the provided cause.
     *
     * @group Static Methods
     */
    static cancel(cause) {
        const p = new CancellablePromise(() => { });
        p.cancel(cause);
        return p;
    }
    /**
     * Creates a new CancellablePromise that cancels
     * after the specified timeout, with the provided cause.
     *
     * If the {@link AbortSignal.timeout} factory method is available,
     * it is used to base the timeout on _active_ time rather than _elapsed_ time.
     * Otherwise, `timeout` falls back to {@link setTimeout}.
     *
     * @group Static Methods
     */
    static timeout(milliseconds, cause) {
        const promise = new CancellablePromise(() => { });
        if (AbortSignal && typeof AbortSignal === 'function' && AbortSignal.timeout && typeof AbortSignal.timeout === 'function') {
            AbortSignal.timeout(milliseconds).addEventListener('abort', () => void promise.cancel(cause));
        }
        else {
            setTimeout(() => void promise.cancel(cause), milliseconds);
        }
        return promise;
    }
    static sleep(milliseconds, value) {
        return new CancellablePromise((resolve) => {
            setTimeout(() => resolve(value), milliseconds);
        });
    }
    /**
     * Creates a new rejected CancellablePromise for the provided reason.
     *
     * @group Static Methods
     */
    static reject(reason) {
        return new CancellablePromise((_, reject) => reject(reason));
    }
    static resolve(value) {
        if (value instanceof CancellablePromise) {
            // Optimise for cancellable promises.
            return value;
        }
        return new CancellablePromise((resolve) => resolve(value));
    }
    /**
     * Creates a new CancellablePromise and returns it in an object, along with its resolve and reject functions
     * and a getter/setter for the cancellation callback.
     *
     * This method is polyfilled, hence available in every OS/webview version.
     *
     * @group Static Methods
     */
    static withResolvers() {
        let result = { oncancelled: null };
        result.promise = new CancellablePromise((resolve, reject) => {
            result.resolve = resolve;
            result.reject = reject;
        }, (cause) => { var _a; (_a = result.oncancelled) === null || _a === void 0 ? void 0 : _a.call(result, cause); });
        return result;
    }
}
/**
 * Returns a callback that implements the cancellation algorithm for the given cancellable promise.
 * The promise returned from the resulting function does not reject.
 */
function cancellerFor(promise, state) {
    let cancellationPromise = undefined;
    return (reason) => {
        if (!state.settled) {
            state.settled = true;
            state.reason = reason;
            promise.reject(reason);
            // Attach an error handler that ignores this specific rejection reason and nothing else.
            // In theory, a sane underlying implementation at this point
            // should always reject with our cancellation reason,
            // hence the handler will never throw.
            void Promise.prototype.then.call(promise.promise, undefined, (err) => {
                if (err !== reason) {
                    throw err;
                }
            });
        }
        // If reason is not set, the promise resolved regularly, hence we must not call oncancelled.
        // If oncancelled is unset, no need to go any further.
        if (!state.reason || !promise.oncancelled) {
            return;
        }
        cancellationPromise = new Promise((resolve) => {
            try {
                resolve(promise.oncancelled(state.reason.cause));
            }
            catch (err) {
                Promise.reject(new CancelledRejectionError(promise.promise, err, "Unhandled exception in oncancelled callback."));
            }
        }).catch((reason) => {
            Promise.reject(new CancelledRejectionError(promise.promise, reason, "Unhandled rejection in oncancelled callback."));
        });
        // Unset oncancelled to prevent repeated calls.
        promise.oncancelled = null;
        return cancellationPromise;
    };
}
/**
 * Returns a callback that implements the resolution algorithm for the given cancellable promise.
 */
function resolverFor(promise, state) {
    return (value) => {
        if (state.resolving) {
            return;
        }
        state.resolving = true;
        if (value === promise.promise) {
            if (state.settled) {
                return;
            }
            state.settled = true;
            promise.reject(new TypeError("A promise cannot be resolved with itself."));
            return;
        }
        if (value != null && (typeof value === 'object' || typeof value === 'function')) {
            let then;
            try {
                then = value.then;
            }
            catch (err) {
                state.settled = true;
                promise.reject(err);
                return;
            }
            if (isCallable(then)) {
                try {
                    let cancel = value.cancel;
                    if (isCallable(cancel)) {
                        const oncancelled = (cause) => {
                            Reflect.apply(cancel, value, [cause]);
                        };
                        if (state.reason) {
                            // If already cancelled, propagate cancellation.
                            // The promise returned from the canceller algorithm does not reject
                            // so it can be discarded safely.
                            void cancellerFor(Object.assign(Object.assign({}, promise), { oncancelled }), state)(state.reason);
                        }
                        else {
                            promise.oncancelled = oncancelled;
                        }
                    }
                }
                catch (_a) { }
                const newState = {
                    root: state.root,
                    resolving: false,
                    get settled() { return this.root.settled; },
                    set settled(value) { this.root.settled = value; },
                    get reason() { return this.root.reason; }
                };
                const rejector = rejectorFor(promise, newState);
                try {
                    Reflect.apply(then, value, [resolverFor(promise, newState), rejector]);
                }
                catch (err) {
                    rejector(err);
                }
                return; // IMPORTANT!
            }
        }
        if (state.settled) {
            return;
        }
        state.settled = true;
        promise.resolve(value);
    };
}
/**
 * Returns a callback that implements the rejection algorithm for the given cancellable promise.
 */
function rejectorFor(promise, state) {
    return (reason) => {
        if (state.resolving) {
            return;
        }
        state.resolving = true;
        if (state.settled) {
            try {
                if (reason instanceof CancelError && state.reason instanceof CancelError && Object.is(reason.cause, state.reason.cause)) {
                    // Swallow late rejections that are CancelErrors whose cancellation cause is the same as ours.
                    return;
                }
            }
            catch (_a) { }
            void Promise.reject(new CancelledRejectionError(promise.promise, reason));
        }
        else {
            state.settled = true;
            promise.reject(reason);
        }
    };
}
/**
 * Cancels all values in an array that look like cancellable thenables.
 * Returns a promise that fulfills once all cancellation procedures for the given values have settled.
 */
function cancelAll(parent, values, cause) {
    const results = [];
    for (const value of values) {
        let cancel;
        try {
            if (!isCallable(value.then)) {
                continue;
            }
            cancel = value.cancel;
            if (!isCallable(cancel)) {
                continue;
            }
        }
        catch (_a) {
            continue;
        }
        let result;
        try {
            result = Reflect.apply(cancel, value, [cause]);
        }
        catch (err) {
            Promise.reject(new CancelledRejectionError(parent, err, "Unhandled exception in cancel method."));
            continue;
        }
        if (!result) {
            continue;
        }
        results.push((result instanceof Promise ? result : Promise.resolve(result)).catch((reason) => {
            Promise.reject(new CancelledRejectionError(parent, reason, "Unhandled rejection in cancel method."));
        }));
    }
    return Promise.all(results);
}
/**
 * Returns its argument.
 */
function identity(x) {
    return x;
}
/**
 * Throws its argument.
 */
function thrower(reason) {
    throw reason;
}
/**
 * Attempts various strategies to convert an error to a string.
 */
function errorMessage(err) {
    try {
        if (err instanceof Error || typeof err !== 'object' || err.toString !== Object.prototype.toString) {
            return "" + err;
        }
    }
    catch (_a) { }
    try {
        return JSON.stringify(err);
    }
    catch (_b) { }
    try {
        return Object.prototype.toString.call(err);
    }
    catch (_c) { }
    return "<could not convert error to string>";
}
/**
 * Gets the current barrier promise for the given cancellable promise. If necessary, initialises the barrier.
 */
function currentBarrier(promise) {
    var _a;
    let pwr = (_a = promise[barrierSym]) !== null && _a !== void 0 ? _a : {};
    if (!('promise' in pwr)) {
        Object.assign(pwr, promiseWithResolvers());
    }
    if (promise[barrierSym] == null) {
        pwr.resolve();
        promise[barrierSym] = pwr;
    }
    return pwr.promise;
}
// Polyfill Promise.withResolvers.
let promiseWithResolvers = Promise.withResolvers;
if (promiseWithResolvers && typeof promiseWithResolvers === 'function') {
    promiseWithResolvers = promiseWithResolvers.bind(Promise);
}
else {
    promiseWithResolvers = function () {
        let resolve;
        let reject;
        const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
        return { promise, resolve, reject };
    };
}

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
if (hasDOM) {
    window._wails = window._wails || {};
}
const call$6 = newRuntimeCaller(objectNames.Call);
const cancelCall = newRuntimeCaller(objectNames.CancelCall);
const callResponses = new Map();
const CallBinding = 0;
const CancelMethod = 0;
/**
 * Generates a unique ID using the nanoid library.
 *
 * @returns A unique ID that does not exist in the callResponses set.
 */
function generateID() {
    let result;
    do {
        result = nanoid();
    } while (callResponses.has(result));
    return result;
}
/**
 * Call a bound method according to the given call options.
 *
 * In case of failure, the returned promise will reject with an exception
 * among ReferenceError (unknown method), TypeError (wrong argument count or type),
 * {@link RuntimeError} (method returned an error), or other (network or internal errors).
 * The exception might have a "cause" field with the value returned
 * by the application- or service-level error marshaling functions.
 *
 * @param options - A method call descriptor.
 * @returns The result of the call.
 */
function Call(options) {
    const id = generateID();
    const result = CancellablePromise.withResolvers();
    callResponses.set(id, { resolve: result.resolve, reject: result.reject });
    const request = call$6(CallBinding, Object.assign({ "call-id": id }, options));
    let running = true;
    request.then((res) => {
        running = false;
        callResponses.delete(id);
        result.resolve(res);
    }, (err) => {
        running = false;
        callResponses.delete(id);
        result.reject(err);
    });
    const cancel = () => {
        callResponses.delete(id);
        return cancelCall(CancelMethod, { "call-id": id }).catch((err) => {
            console.error("Error while requesting binding call cancellation:", err);
        });
    };
    result.oncancelled = () => {
        if (running) {
            return cancel();
        }
        else {
            return request.then(cancel);
        }
    };
    return result.promise;
}
/**
 * Calls a bound method by name with the specified arguments.
 * See {@link Call} for details.
 *
 * @param methodName - The name of the method in the format 'package.struct.method'.
 * @param args - The arguments to pass to the method.
 * @returns The result of the method call.
 */
function ByName(methodName, ...args) {
    return Call({ methodName, args });
}
/**
 * Calls a method by its numeric ID with the specified arguments.
 * See {@link Call} for details.
 *
 * @param methodID - The ID of the method to call.
 * @param args - The arguments to pass to the method.
 * @return The result of the method call.
 */
function ByID(methodID, ...args) {
    return Call({ methodID, args });
}

const calls = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    ByID,
    ByName,
    Call,
    RuntimeError
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
const call$5 = newRuntimeCaller(objectNames.Clipboard);
const ClipboardSetText = 0;
const ClipboardText = 1;
/**
 * Sets the text to the Clipboard.
 *
 * @param text - The text to be set to the Clipboard.
 * @return A Promise that resolves when the operation is successful.
 */
function SetText(text) {
    return call$5(ClipboardSetText, { text });
}
/**
 * Get the Clipboard text
 *
 * @returns A promise that resolves with the text from the Clipboard.
 */
function Text() {
    return call$5(ClipboardText);
}

const clipboard = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    SetText,
    Text
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
/**
 * Any is a dummy creation function for simple or unknown types.
 */
function Any(source) {
    return source;
}
/**
 * ByteSlice is a creation function that replaces
 * null strings with empty strings.
 */
function ByteSlice(source) {
    return ((source == null) ? "" : source);
}
/**
 * Array takes a creation function for an arbitrary type
 * and returns an in-place creation function for an array
 * whose elements are of that type.
 */
function Array$1(element) {
    if (element === Any) {
        return (source) => (source === null ? [] : source);
    }
    return (source) => {
        if (source === null) {
            return [];
        }
        for (let i = 0; i < source.length; i++) {
            source[i] = element(source[i]);
        }
        return source;
    };
}
/**
 * Map takes creation functions for two arbitrary types
 * and returns an in-place creation function for an object
 * whose keys and values are of those types.
 */
function Map$1(key, value) {
    if (value === Any) {
        return (source) => (source === null ? {} : source);
    }
    return (source) => {
        if (source === null) {
            return {};
        }
        for (const key in source) {
            source[key] = value(source[key]);
        }
        return source;
    };
}
/**
 * Nullable takes a creation function for an arbitrary type
 * and returns a creation function for a nullable value of that type.
 */
function Nullable(element) {
    if (element === Any) {
        return Any;
    }
    return (source) => (source === null ? null : element(source));
}
/**
 * Struct takes an object mapping field names to creation functions
 * and returns an in-place creation function for a struct.
 */
function Struct(createField) {
    let allAny = true;
    for (const name in createField) {
        if (createField[name] !== Any) {
            allAny = false;
            break;
        }
    }
    if (allAny) {
        return Any;
    }
    return (source) => {
        for (const name in createField) {
            if (name in source) {
                source[name] = createField[name](source[name]);
            }
        }
        return source;
    };
}
/**
 * DateFromTime is a creation function that converts RFC3339 strings
 * (from Go's time.Time JSON marshaling) to JavaScript Date objects.
 */
function DateFromTime(source) {
    return new Date(source);
}
/**
 * Maps known event names to creation functions for their data types.
 * Will be monkey-patched by the binding generator.
 */
const Events$1 = {};

const create = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    Any,
    Array: Array$1,
    ByteSlice,
    DateFromTime,
    Events: Events$1,
    Map: Map$1,
    Nullable,
    Struct
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
if (hasDOM) {
    window._wails = window._wails || {};
}
const call$4 = newRuntimeCaller(objectNames.Dialog);
// Define constants from the `methods` object in Title Case
const DialogInfo = 0;
const DialogWarning = 1;
const DialogError = 2;
const DialogQuestion = 3;
const DialogOpenFile = 4;
const DialogSaveFile = 5;
/**
 * Presents a dialog of specified type with the given options.
 *
 * @param type - Dialog type.
 * @param options - Options for the dialog.
 * @returns A promise that resolves with result of dialog.
 */
function dialog(type, options = {}) {
    return call$4(type, options);
}
/**
 * Presents an info dialog.
 *
 * @param options - Dialog options
 * @returns A promise that resolves with the label of the chosen button.
 */
function Info(options) { return dialog(DialogInfo, options); }
/**
 * Presents a warning dialog.
 *
 * @param options - Dialog options.
 * @returns A promise that resolves with the label of the chosen button.
 */
function Warning(options) { return dialog(DialogWarning, options); }
/**
 * Presents an error dialog.
 *
 * @param options - Dialog options.
 * @returns A promise that resolves with the label of the chosen button.
 */
function Error$1(options) { return dialog(DialogError, options); }
/**
 * Presents a question dialog.
 *
 * @param options - Dialog options.
 * @returns A promise that resolves with the label of the chosen button.
 */
function Question(options) { return dialog(DialogQuestion, options); }
function OpenFile(options) { var _a; return (_a = dialog(DialogOpenFile, options)) !== null && _a !== void 0 ? _a : []; }
/**
 * Presents a file selection dialog to pick a file to save.
 *
 * @param options - Dialog options.
 * @returns Selected file, or a blank string if no file has been selected.
 */
function SaveFile(options) { return dialog(DialogSaveFile, options); }

const dialogs = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    Error: Error$1,
    Info,
    OpenFile,
    Question,
    SaveFile,
    Warning
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
// The following utilities have been factored out of ./events.ts
// for testing purposes.
const eventListeners = new Map();
class Listener {
    constructor(eventName, callback, maxCallbacks) {
        this.eventName = eventName;
        this.callback = callback;
        this.maxCallbacks = maxCallbacks || -1;
    }
    dispatch(data) {
        try {
            this.callback(data);
        }
        catch (err) {
            console.error(err);
        }
        if (this.maxCallbacks === -1)
            return false;
        this.maxCallbacks -= 1;
        return this.maxCallbacks === 0;
    }
}
function listenerOff(listener) {
    let listeners = eventListeners.get(listener.eventName);
    if (!listeners) {
        return;
    }
    listeners = listeners.filter(l => l !== listener);
    if (listeners.length === 0) {
        eventListeners.delete(listener.eventName);
    }
    else {
        eventListeners.set(listener.eventName, listeners);
    }
}

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
// Cynhyrchwyd y ffeil hon yn awtomatig. PEIDIWCH Â MODIWL
// This file is automatically generated. DO NOT EDIT
const Types = Object.freeze({
    Windows: Object.freeze({
        APMPowerSettingChange: "windows:APMPowerSettingChange",
        APMPowerStatusChange: "windows:APMPowerStatusChange",
        APMResumeAutomatic: "windows:APMResumeAutomatic",
        APMResumeSuspend: "windows:APMResumeSuspend",
        APMSuspend: "windows:APMSuspend",
        ApplicationStarted: "windows:ApplicationStarted",
        SystemThemeChanged: "windows:SystemThemeChanged",
        WebViewNavigationCompleted: "windows:WebViewNavigationCompleted",
        WindowActive: "windows:WindowActive",
        WindowBackgroundErase: "windows:WindowBackgroundErase",
        WindowClickActive: "windows:WindowClickActive",
        WindowClosing: "windows:WindowClosing",
        WindowDidMove: "windows:WindowDidMove",
        WindowDidResize: "windows:WindowDidResize",
        WindowDPIChanged: "windows:WindowDPIChanged",
        WindowDragDrop: "windows:WindowDragDrop",
        WindowDragEnter: "windows:WindowDragEnter",
        WindowDragLeave: "windows:WindowDragLeave",
        WindowDragOver: "windows:WindowDragOver",
        WindowEndMove: "windows:WindowEndMove",
        WindowEndResize: "windows:WindowEndResize",
        WindowFullscreen: "windows:WindowFullscreen",
        WindowHide: "windows:WindowHide",
        WindowInactive: "windows:WindowInactive",
        WindowKeyDown: "windows:WindowKeyDown",
        WindowKeyUp: "windows:WindowKeyUp",
        WindowKillFocus: "windows:WindowKillFocus",
        WindowNonClientHit: "windows:WindowNonClientHit",
        WindowNonClientMouseDown: "windows:WindowNonClientMouseDown",
        WindowNonClientMouseLeave: "windows:WindowNonClientMouseLeave",
        WindowNonClientMouseMove: "windows:WindowNonClientMouseMove",
        WindowNonClientMouseUp: "windows:WindowNonClientMouseUp",
        WindowPaint: "windows:WindowPaint",
        WindowRestore: "windows:WindowRestore",
        WindowSetFocus: "windows:WindowSetFocus",
        WindowShow: "windows:WindowShow",
        WindowStartMove: "windows:WindowStartMove",
        WindowStartResize: "windows:WindowStartResize",
        WindowUnFullscreen: "windows:WindowUnFullscreen",
        WindowZOrderChanged: "windows:WindowZOrderChanged",
        WindowMinimise: "windows:WindowMinimise",
        WindowUnMinimise: "windows:WindowUnMinimise",
        WindowMaximise: "windows:WindowMaximise",
        WindowUnMaximise: "windows:WindowUnMaximise",
    }),
    Mac: Object.freeze({
        ApplicationDidBecomeActive: "mac:ApplicationDidBecomeActive",
        ApplicationDidChangeBackingProperties: "mac:ApplicationDidChangeBackingProperties",
        ApplicationDidChangeEffectiveAppearance: "mac:ApplicationDidChangeEffectiveAppearance",
        ApplicationDidChangeIcon: "mac:ApplicationDidChangeIcon",
        ApplicationDidChangeOcclusionState: "mac:ApplicationDidChangeOcclusionState",
        ApplicationDidChangeScreenParameters: "mac:ApplicationDidChangeScreenParameters",
        ApplicationDidChangeStatusBarFrame: "mac:ApplicationDidChangeStatusBarFrame",
        ApplicationDidChangeStatusBarOrientation: "mac:ApplicationDidChangeStatusBarOrientation",
        ApplicationDidChangeTheme: "mac:ApplicationDidChangeTheme",
        ApplicationDidFinishLaunching: "mac:ApplicationDidFinishLaunching",
        ApplicationDidHide: "mac:ApplicationDidHide",
        ApplicationDidResignActive: "mac:ApplicationDidResignActive",
        ApplicationDidUnhide: "mac:ApplicationDidUnhide",
        ApplicationDidUpdate: "mac:ApplicationDidUpdate",
        ApplicationDidWake: "mac:ApplicationDidWake",
        ApplicationScreensDidSleep: "mac:ApplicationScreensDidSleep",
        ApplicationScreensDidWake: "mac:ApplicationScreensDidWake",
        ApplicationShouldHandleReopen: "mac:ApplicationShouldHandleReopen",
        ApplicationWillBecomeActive: "mac:ApplicationWillBecomeActive",
        ApplicationWillFinishLaunching: "mac:ApplicationWillFinishLaunching",
        ApplicationWillHide: "mac:ApplicationWillHide",
        ApplicationWillResignActive: "mac:ApplicationWillResignActive",
        ApplicationWillSleep: "mac:ApplicationWillSleep",
        ApplicationWillTerminate: "mac:ApplicationWillTerminate",
        ApplicationWillUnhide: "mac:ApplicationWillUnhide",
        ApplicationWillUpdate: "mac:ApplicationWillUpdate",
        MenuDidAddItem: "mac:MenuDidAddItem",
        MenuDidBeginTracking: "mac:MenuDidBeginTracking",
        MenuDidClose: "mac:MenuDidClose",
        MenuDidDisplayItem: "mac:MenuDidDisplayItem",
        MenuDidEndTracking: "mac:MenuDidEndTracking",
        MenuDidHighlightItem: "mac:MenuDidHighlightItem",
        MenuDidOpen: "mac:MenuDidOpen",
        MenuDidPopUp: "mac:MenuDidPopUp",
        MenuDidRemoveItem: "mac:MenuDidRemoveItem",
        MenuDidSendAction: "mac:MenuDidSendAction",
        MenuDidSendActionToItem: "mac:MenuDidSendActionToItem",
        MenuDidUpdate: "mac:MenuDidUpdate",
        MenuWillAddItem: "mac:MenuWillAddItem",
        MenuWillBeginTracking: "mac:MenuWillBeginTracking",
        MenuWillDisplayItem: "mac:MenuWillDisplayItem",
        MenuWillEndTracking: "mac:MenuWillEndTracking",
        MenuWillHighlightItem: "mac:MenuWillHighlightItem",
        MenuWillOpen: "mac:MenuWillOpen",
        MenuWillPopUp: "mac:MenuWillPopUp",
        MenuWillRemoveItem: "mac:MenuWillRemoveItem",
        MenuWillSendAction: "mac:MenuWillSendAction",
        MenuWillSendActionToItem: "mac:MenuWillSendActionToItem",
        MenuWillUpdate: "mac:MenuWillUpdate",
        WebViewDidCommitNavigation: "mac:WebViewDidCommitNavigation",
        WebViewDidFinishNavigation: "mac:WebViewDidFinishNavigation",
        WebViewDidReceiveServerRedirectForProvisionalNavigation: "mac:WebViewDidReceiveServerRedirectForProvisionalNavigation",
        WebViewDidStartProvisionalNavigation: "mac:WebViewDidStartProvisionalNavigation",
        WindowDidBecomeKey: "mac:WindowDidBecomeKey",
        WindowDidBecomeMain: "mac:WindowDidBecomeMain",
        WindowDidBeginSheet: "mac:WindowDidBeginSheet",
        WindowDidChangeAlpha: "mac:WindowDidChangeAlpha",
        WindowDidChangeBackingLocation: "mac:WindowDidChangeBackingLocation",
        WindowDidChangeBackingProperties: "mac:WindowDidChangeBackingProperties",
        WindowDidChangeCollectionBehavior: "mac:WindowDidChangeCollectionBehavior",
        WindowDidChangeEffectiveAppearance: "mac:WindowDidChangeEffectiveAppearance",
        WindowDidChangeOcclusionState: "mac:WindowDidChangeOcclusionState",
        WindowDidChangeOrderingMode: "mac:WindowDidChangeOrderingMode",
        WindowDidChangeScreen: "mac:WindowDidChangeScreen",
        WindowDidChangeScreenParameters: "mac:WindowDidChangeScreenParameters",
        WindowDidChangeScreenProfile: "mac:WindowDidChangeScreenProfile",
        WindowDidChangeScreenSpace: "mac:WindowDidChangeScreenSpace",
        WindowDidChangeScreenSpaceProperties: "mac:WindowDidChangeScreenSpaceProperties",
        WindowDidChangeSharingType: "mac:WindowDidChangeSharingType",
        WindowDidChangeSpace: "mac:WindowDidChangeSpace",
        WindowDidChangeSpaceOrderingMode: "mac:WindowDidChangeSpaceOrderingMode",
        WindowDidChangeTitle: "mac:WindowDidChangeTitle",
        WindowDidChangeToolbar: "mac:WindowDidChangeToolbar",
        WindowDidDeminiaturize: "mac:WindowDidDeminiaturize",
        WindowDidEndSheet: "mac:WindowDidEndSheet",
        WindowDidEnterFullScreen: "mac:WindowDidEnterFullScreen",
        WindowDidEnterVersionBrowser: "mac:WindowDidEnterVersionBrowser",
        WindowDidExitFullScreen: "mac:WindowDidExitFullScreen",
        WindowDidExitVersionBrowser: "mac:WindowDidExitVersionBrowser",
        WindowDidExpose: "mac:WindowDidExpose",
        WindowDidFocus: "mac:WindowDidFocus",
        WindowDidMiniaturize: "mac:WindowDidMiniaturize",
        WindowDidMove: "mac:WindowDidMove",
        WindowDidOrderOffScreen: "mac:WindowDidOrderOffScreen",
        WindowDidOrderOnScreen: "mac:WindowDidOrderOnScreen",
        WindowDidResignKey: "mac:WindowDidResignKey",
        WindowDidResignMain: "mac:WindowDidResignMain",
        WindowDidResize: "mac:WindowDidResize",
        WindowDidUpdate: "mac:WindowDidUpdate",
        WindowDidUpdateAlpha: "mac:WindowDidUpdateAlpha",
        WindowDidUpdateCollectionBehavior: "mac:WindowDidUpdateCollectionBehavior",
        WindowDidUpdateCollectionProperties: "mac:WindowDidUpdateCollectionProperties",
        WindowDidUpdateShadow: "mac:WindowDidUpdateShadow",
        WindowDidUpdateTitle: "mac:WindowDidUpdateTitle",
        WindowDidUpdateToolbar: "mac:WindowDidUpdateToolbar",
        WindowDidZoom: "mac:WindowDidZoom",
        WindowFileDraggingEntered: "mac:WindowFileDraggingEntered",
        WindowFileDraggingExited: "mac:WindowFileDraggingExited",
        WindowFileDraggingPerformed: "mac:WindowFileDraggingPerformed",
        WindowHide: "mac:WindowHide",
        WindowMaximise: "mac:WindowMaximise",
        WindowUnMaximise: "mac:WindowUnMaximise",
        WindowMinimise: "mac:WindowMinimise",
        WindowUnMinimise: "mac:WindowUnMinimise",
        WindowShouldClose: "mac:WindowShouldClose",
        WindowShow: "mac:WindowShow",
        WindowWillBecomeKey: "mac:WindowWillBecomeKey",
        WindowWillBecomeMain: "mac:WindowWillBecomeMain",
        WindowWillBeginSheet: "mac:WindowWillBeginSheet",
        WindowWillChangeOrderingMode: "mac:WindowWillChangeOrderingMode",
        WindowWillClose: "mac:WindowWillClose",
        WindowWillDeminiaturize: "mac:WindowWillDeminiaturize",
        WindowWillEnterFullScreen: "mac:WindowWillEnterFullScreen",
        WindowWillEnterVersionBrowser: "mac:WindowWillEnterVersionBrowser",
        WindowWillExitFullScreen: "mac:WindowWillExitFullScreen",
        WindowWillExitVersionBrowser: "mac:WindowWillExitVersionBrowser",
        WindowWillFocus: "mac:WindowWillFocus",
        WindowWillMiniaturize: "mac:WindowWillMiniaturize",
        WindowWillMove: "mac:WindowWillMove",
        WindowWillOrderOffScreen: "mac:WindowWillOrderOffScreen",
        WindowWillOrderOnScreen: "mac:WindowWillOrderOnScreen",
        WindowWillResignMain: "mac:WindowWillResignMain",
        WindowWillResize: "mac:WindowWillResize",
        WindowWillUnfocus: "mac:WindowWillUnfocus",
        WindowWillUpdate: "mac:WindowWillUpdate",
        WindowWillUpdateAlpha: "mac:WindowWillUpdateAlpha",
        WindowWillUpdateCollectionBehavior: "mac:WindowWillUpdateCollectionBehavior",
        WindowWillUpdateCollectionProperties: "mac:WindowWillUpdateCollectionProperties",
        WindowWillUpdateShadow: "mac:WindowWillUpdateShadow",
        WindowWillUpdateTitle: "mac:WindowWillUpdateTitle",
        WindowWillUpdateToolbar: "mac:WindowWillUpdateToolbar",
        WindowWillUpdateVisibility: "mac:WindowWillUpdateVisibility",
        WindowWillUseStandardFrame: "mac:WindowWillUseStandardFrame",
        WindowZoomIn: "mac:WindowZoomIn",
        WindowZoomOut: "mac:WindowZoomOut",
        WindowZoomReset: "mac:WindowZoomReset",
        WebViewWebContentProcessDidTerminate: "mac:WebViewWebContentProcessDidTerminate",
    }),
    Linux: Object.freeze({
        ApplicationStartup: "linux:ApplicationStartup",
        SystemDidWake: "linux:SystemDidWake",
        SystemThemeChanged: "linux:SystemThemeChanged",
        SystemWillSleep: "linux:SystemWillSleep",
        WindowDeleteEvent: "linux:WindowDeleteEvent",
        WindowDidMove: "linux:WindowDidMove",
        WindowDidResize: "linux:WindowDidResize",
        WindowFocusIn: "linux:WindowFocusIn",
        WindowFocusOut: "linux:WindowFocusOut",
        WindowLoadStarted: "linux:WindowLoadStarted",
        WindowLoadRedirected: "linux:WindowLoadRedirected",
        WindowLoadCommitted: "linux:WindowLoadCommitted",
        WindowLoadFinished: "linux:WindowLoadFinished",
    }),
    iOS: Object.freeze({
        ApplicationDidBecomeActive: "ios:ApplicationDidBecomeActive",
        ApplicationDidEnterBackground: "ios:ApplicationDidEnterBackground",
        ApplicationDidFinishLaunching: "ios:ApplicationDidFinishLaunching",
        ApplicationDidReceiveMemoryWarning: "ios:ApplicationDidReceiveMemoryWarning",
        ApplicationWillEnterForeground: "ios:ApplicationWillEnterForeground",
        ApplicationWillResignActive: "ios:ApplicationWillResignActive",
        ApplicationWillTerminate: "ios:ApplicationWillTerminate",
        WindowDidLoad: "ios:WindowDidLoad",
        WindowWillAppear: "ios:WindowWillAppear",
        WindowDidAppear: "ios:WindowDidAppear",
        WindowWillDisappear: "ios:WindowWillDisappear",
        WindowDidDisappear: "ios:WindowDidDisappear",
        WindowSafeAreaInsetsChanged: "ios:WindowSafeAreaInsetsChanged",
        WindowOrientationChanged: "ios:WindowOrientationChanged",
        WindowTouchBegan: "ios:WindowTouchBegan",
        WindowTouchMoved: "ios:WindowTouchMoved",
        WindowTouchEnded: "ios:WindowTouchEnded",
        WindowTouchCancelled: "ios:WindowTouchCancelled",
        WebViewDidStartNavigation: "ios:WebViewDidStartNavigation",
        WebViewDidFinishNavigation: "ios:WebViewDidFinishNavigation",
        WebViewDidFailNavigation: "ios:WebViewDidFailNavigation",
        WebViewDecidePolicyForNavigationAction: "ios:WebViewDecidePolicyForNavigationAction",
        BatteryChanged: "ios:BatteryChanged",
        NetworkChanged: "ios:NetworkChanged",
        ThemeChanged: "ios:ThemeChanged",
        ScreenLocked: "ios:ScreenLocked",
        ScreenUnlocked: "ios:ScreenUnlocked",
    }),
    Android: Object.freeze({
        ActivityCreated: "android:ActivityCreated",
        ActivityStarted: "android:ActivityStarted",
        ActivityResumed: "android:ActivityResumed",
        ActivityPaused: "android:ActivityPaused",
        ActivityStopped: "android:ActivityStopped",
        ActivityDestroyed: "android:ActivityDestroyed",
        ApplicationLowMemory: "android:ApplicationLowMemory",
        WebViewPageStarted: "android:WebViewPageStarted",
        WebViewPageFinished: "android:WebViewPageFinished",
        BatteryChanged: "android:BatteryChanged",
        NetworkChanged: "android:NetworkChanged",
        ThemeChanged: "android:ThemeChanged",
        ScreenLocked: "android:ScreenLocked",
        ScreenUnlocked: "android:ScreenUnlocked",
    }),
    Common: Object.freeze({
        ApplicationOpenedWithFile: "common:ApplicationOpenedWithFile",
        ApplicationStarted: "common:ApplicationStarted",
        ApplicationLaunchedWithUrl: "common:ApplicationLaunchedWithUrl",
        ThemeChanged: "common:ThemeChanged",
        SystemDidWake: "common:SystemDidWake",
        SystemWillSleep: "common:SystemWillSleep",
        WindowClosing: "common:WindowClosing",
        WindowDidMove: "common:WindowDidMove",
        WindowDidResize: "common:WindowDidResize",
        WindowDPIChanged: "common:WindowDPIChanged",
        WindowFilesDropped: "common:WindowFilesDropped",
        WindowFocus: "common:WindowFocus",
        WindowFullscreen: "common:WindowFullscreen",
        WindowHide: "common:WindowHide",
        WindowLostFocus: "common:WindowLostFocus",
        WindowMaximise: "common:WindowMaximise",
        WindowMinimise: "common:WindowMinimise",
        WindowToggleFrameless: "common:WindowToggleFrameless",
        WindowRestore: "common:WindowRestore",
        WindowRuntimeReady: "common:WindowRuntimeReady",
        WindowShow: "common:WindowShow",
        WindowUnFullscreen: "common:WindowUnFullscreen",
        WindowUnMaximise: "common:WindowUnMaximise",
        WindowUnMinimise: "common:WindowUnMinimise",
        WindowZoom: "common:WindowZoom",
        WindowZoomIn: "common:WindowZoomIn",
        WindowZoomOut: "common:WindowZoomOut",
        WindowZoomReset: "common:WindowZoomReset",
        BatteryChanged: "common:BatteryChanged",
        NetworkChanged: "common:NetworkChanged",
        ScreenLocked: "common:ScreenLocked",
        ScreenUnlocked: "common:ScreenUnlocked",
        LowMemory: "common:LowMemory",
    }),
});

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
if (hasDOM) {
    window._wails = window._wails || {};
    window._wails.dispatchWailsEvent = dispatchWailsEvent;
}
const call$3 = newRuntimeCaller(objectNames.Events);
const EmitMethod = 0;
/**
 * Represents a system event or a custom event emitted through wails-provided facilities.
 */
class WailsEvent {
    constructor(name, data) {
        this.name = name;
        this.data = data !== null && data !== void 0 ? data : null;
    }
}
function dispatchWailsEvent(event) {
    let listeners = eventListeners.get(event.name);
    if (!listeners) {
        return;
    }
    let wailsEvent = new WailsEvent(event.name, (event.name in Events$1) ? Events$1[event.name](event.data) : event.data);
    if ('sender' in event) {
        wailsEvent.sender = event.sender;
    }
    // Dispatch to a snapshot, then remove all expired listeners in a single
    // post-dispatch filter of the live map.
    // - Writing the snapshot back wholesale would undo subscription changes
    //   made inside a handler (#4393).
    // - Calling listenerOff() per expired listener inside the loop is O(n²)
    //   when many listeners expire on the same event.
    // Filtering the live array once after dispatch is O(n) and still honours
    // any listeners added or removed by handlers during dispatch.
    const expired = new Set();
    for (const listener of listeners.slice()) {
        if (listener.dispatch(wailsEvent)) {
            expired.add(listener);
        }
    }
    if (expired.size > 0) {
        const live = eventListeners.get(event.name);
        if (live) {
            const remaining = live.filter(l => !expired.has(l));
            if (remaining.length === 0) {
                eventListeners.delete(event.name);
            }
            else {
                eventListeners.set(event.name, remaining);
            }
        }
    }
}
/**
 * Register a callback function to be called multiple times for a specific event.
 *
 * @param eventName - The name of the event to register the callback for.
 * @param callback - The callback function to be called when the event is triggered.
 * @param maxCallbacks - The maximum number of times the callback can be called for the event. Once the maximum number is reached, the callback will no longer be called.
 * @returns A function that, when called, will unregister the callback from the event.
 */
function OnMultiple(eventName, callback, maxCallbacks) {
    let listeners = eventListeners.get(eventName) || [];
    const thisListener = new Listener(eventName, callback, maxCallbacks);
    listeners.push(thisListener);
    eventListeners.set(eventName, listeners);
    return () => listenerOff(thisListener);
}
/**
 * Registers a callback function to be executed when the specified event occurs.
 *
 * @param eventName - The name of the event to register the callback for.
 * @param callback - The callback function to be called when the event is triggered.
 * @returns A function that, when called, will unregister the callback from the event.
 */
function On(eventName, callback) {
    return OnMultiple(eventName, callback, -1);
}
/**
 * Registers a callback function to be executed only once for the specified event.
 *
 * @param eventName - The name of the event to register the callback for.
 * @param callback - The callback function to be called when the event is triggered.
 * @returns A function that, when called, will unregister the callback from the event.
 */
function Once(eventName, callback) {
    return OnMultiple(eventName, callback, 1);
}
/**
 * Removes event listeners for the specified event names.
 *
 * @param eventNames - The name of the events to remove listeners for.
 */
function Off(...eventNames) {
    eventNames.forEach(eventName => eventListeners.delete(eventName));
}
/**
 * Removes all event listeners.
 */
function OffAll() {
    eventListeners.clear();
}
function Emit(name, data) {
    return call$3(EmitMethod, new WailsEvent(name, data));
}

const events = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    Emit,
    Off,
    OffAll,
    On,
    OnMultiple,
    Once,
    Types,
    WailsEvent
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
const call$2 = newRuntimeCaller(objectNames.Screens);
const getAll = 0;
const getPrimary = 1;
const getCurrent = 2;
const getByID = 3;
const getByIndex = 4;
/**
 * Gets all screens.
 *
 * @returns A promise that resolves to an array of Screen objects.
 */
function GetAll() {
    return call$2(getAll);
}
/**
 * Gets the primary screen.
 *
 * @returns A promise that resolves to the primary screen.
 */
function GetPrimary() {
    return call$2(getPrimary);
}
/**
 * Gets the current active screen.
 *
 * @returns A promise that resolves with the current active screen.
 */
function GetCurrent() {
    return call$2(getCurrent);
}
/**
 * Gets a screen by its unique display ID.
 *
 * @param id - The unique identifier of the screen.
 * @returns A promise that resolves to the matching Screen.
 */
function GetByID(id) {
    return call$2(getByID, { id });
}
/**
 * Gets a screen by its index in the screen list.
 *
 * @param index - The zero-based index of the screen.
 * @returns A promise that resolves to the matching Screen.
 */
function GetByIndex(index) {
    return call$2(getByIndex, { index });
}

const screens = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    GetAll,
    GetByID,
    GetByIndex,
    GetCurrent,
    GetPrimary
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _     __     _ __
| |  / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
const call$1 = newRuntimeCaller(objectNames.IOS);
// Method IDs
const HapticsImpact = 0;
const DeviceInfo$1 = 1;
var Haptics$1;
(function (Haptics) {
    function Impact(style = "medium") {
        return call$1(HapticsImpact, { style });
    }
    Haptics.Impact = Impact;
})(Haptics$1 || (Haptics$1 = {}));
var Device$1;
(function (Device) {
    function Info() {
        return call$1(DeviceInfo$1);
    }
    Device.Info = Info;
})(Device$1 || (Device$1 = {}));

const ios = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    get Device () { return Device$1; },
    get Haptics () { return Haptics$1; }
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _     __     _ __
| |  / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
const call = newRuntimeCaller(objectNames.Android);
// Method IDs (must match messageprocessor_android.go)
const HapticsVibrate = 0;
const DeviceInfo = 1;
const ToastShow = 2;
var Haptics;
(function (Haptics) {
    /** Vibrate the device for the given duration in milliseconds. */
    function Vibrate(durationMs = 100) {
        return call(HapticsVibrate, { duration: durationMs });
    }
    Haptics.Vibrate = Vibrate;
})(Haptics || (Haptics = {}));
var Device;
(function (Device) {
    /** Return information about the Android device. */
    function Info() {
        return call(DeviceInfo);
    }
    Device.Info = Info;
})(Device || (Device = {}));
var Toast;
(function (Toast) {
    /** Show a short Android toast message. */
    function Show(message) {
        return call(ToastShow, { message });
    }
    Toast.Show = Show;
})(Toast || (Toast = {}));

const android = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    get Device () { return Device; },
    get Haptics () { return Haptics; },
    get Toast () { return Toast; }
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
/**
 * Updater event name constants.
 *
 * Use these instead of hard-coding string literals when subscribing to
 * updater events from JavaScript:
 *
 *     import { Events, Updater } from "@wailsio/runtime";
 *
 *     Events.On(Updater.Events.UpdateAvailable, (e) => {
 *         console.log("update found:", e.data.version);
 *     });
 *
 *     Events.On(Updater.Events.DownloadProgress, (e) => {
 *         const p = e.data;
 *         console.log(`${p.written} / ${p.total} bytes`);
 *     });
 *
 * Mirrors the Go-side constants in `pkg/updater/events.go` and the
 * user-action constants in `pkg/updater/window_lifecycle.go`. Any
 * changes here must stay in sync with those files — there's an
 * integration test that asserts the strings match.
 */
const Events = Object.freeze({
    /** A Check round-trip is starting. Payload: null. */
    CheckStarted: "wails:updater:check-started",
    /** Check found a newer release. Payload: Release. */
    UpdateAvailable: "wails:updater:update-available",
    /** Check confirmed the caller is up to date. Payload: null. */
    NoUpdate: "wails:updater:no-update",
    /** Download is starting. Payload: Release. */
    DownloadStarted: "wails:updater:download-started",
    /** Periodic progress tick during download (~10 Hz). Payload: Progress. */
    DownloadProgress: "wails:updater:download-progress",
    /** All bytes are on disk, but verification has not yet started. Payload: Release. */
    DownloadComplete: "wails:updater:download-complete",
    /** Signature / digest verification has started. Payload: Release. */
    Verifying: "wails:updater:verifying",
    /** The Updater is swapping the binary into place. Payload: Release. */
    Installing: "wails:updater:installing",
    /** Update is staged and a restart is pending. Payload: Release. */
    UpdateReady: "wails:updater:update-ready",
    /** Something failed. Payload: ErrorInfo { stage, message, provider }. */
    Error: "wails:updater:error",
    /** Host-side context delivered once per session. Payload: Meta { currentVersion, skippedVersion }. */
    Meta: "wails:updater:meta",
    /** Sub-namespace: user-action events that the UI emits BACK to the host. */
    User: Object.freeze({
        /** User clicked Install on an Available update. */
        Install: "wails:updater:user:install",
        /** User clicked Restart & Apply on a Ready update. */
        Restart: "wails:updater:user:restart",
        /** User clicked Skip This Version. */
        Skip: "wails:updater:user:skip",
        /** User clicked Remind Me Later. */
        Remind: "wails:updater:user:remind",
        /** User clicked Close / Cancel. */
        Cancel: "wails:updater:user:cancel",
    }),
    /** Sub-namespace: framework-internal events the UI emits to coordinate
     *  with the host. Most app code can ignore these. */
    Window: Object.freeze({
        /** The window finished loading and asks the host to replay current state. */
        Ready: "wails:updater:window:ready",
    }),
});

const updater = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    Events
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
// Drop target constants
const DROP_TARGET_ATTRIBUTE = 'data-file-drop-target';
const DROP_TARGET_ACTIVE_CLASS = 'file-drop-target-active';
let currentDropTarget = null;
const PositionMethod = 0;
const CenterMethod = 1;
const CloseMethod = 2;
const DisableSizeConstraintsMethod = 3;
const EnableSizeConstraintsMethod = 4;
const FocusMethod = 5;
const ForceReloadMethod = 6;
const FullscreenMethod = 7;
const GetScreenMethod = 8;
const GetZoomMethod = 9;
const HeightMethod = 10;
const HideMethod = 11;
const IsFocusedMethod = 12;
const IsFullscreenMethod = 13;
const IsMaximisedMethod = 14;
const IsMinimisedMethod = 15;
const MaximiseMethod = 16;
const MinimiseMethod = 17;
const NameMethod = 18;
const OpenDevToolsMethod = 19;
const RelativePositionMethod = 20;
const ReloadMethod = 21;
const ResizableMethod = 22;
const RestoreMethod = 23;
const SetPositionMethod = 24;
const SetAlwaysOnTopMethod = 25;
const SetBackgroundColourMethod = 26;
const SetFramelessMethod = 27;
const SetFullscreenButtonEnabledMethod = 28;
const SetMaxSizeMethod = 29;
const SetMinSizeMethod = 30;
const SetRelativePositionMethod = 31;
const SetResizableMethod = 32;
const SetSizeMethod = 33;
const SetTitleMethod = 34;
const SetZoomMethod = 35;
const ShowMethod = 36;
const SizeMethod = 37;
const ToggleFullscreenMethod = 38;
const ToggleMaximiseMethod = 39;
const ToggleFramelessMethod = 40;
const UnFullscreenMethod = 41;
const UnMaximiseMethod = 42;
const UnMinimiseMethod = 43;
const WidthMethod = 44;
const ZoomMethod = 45;
const ZoomInMethod = 46;
const ZoomOutMethod = 47;
const ZoomResetMethod = 48;
const SnapAssistMethod = 49;
const FilesDropped = 50;
const PrintMethod = 51;
const SetScreenMethod = 52;
/**
 * Finds the nearest drop target element by walking up the DOM tree.
 */
function getDropTargetElement(element) {
    if (!element) {
        return null;
    }
    return element.closest(`[${DROP_TARGET_ATTRIBUTE}]`);
}
/**
 * Check if we can use WebView2's postMessageWithAdditionalObjects (Windows)
 * Also checks that EnableFileDrop is true for this window.
 */
function canResolveFilePaths() {
    var _a, _b, _c, _d;
    // Must have WebView2's postMessageWithAdditionalObjects API (Windows only)
    if (((_b = (_a = window.chrome) === null || _a === void 0 ? void 0 : _a.webview) === null || _b === void 0 ? void 0 : _b.postMessageWithAdditionalObjects) == null) {
        return false;
    }
    // Must have EnableFileDrop set to true for this window
    // This flag is set by the Go backend during runtime initialization
    return ((_d = (_c = window._wails) === null || _c === void 0 ? void 0 : _c.flags) === null || _d === void 0 ? void 0 : _d.enableFileDrop) === true;
}
/**
 * Send file drop to backend via WebView2 (Windows only)
 */
function resolveFilePaths(x, y, files) {
    var _a, _b;
    if ((_b = (_a = window.chrome) === null || _a === void 0 ? void 0 : _a.webview) === null || _b === void 0 ? void 0 : _b.postMessageWithAdditionalObjects) {
        window.chrome.webview.postMessageWithAdditionalObjects(`file:drop:${x}:${y}`, files);
    }
}
// Native drag state (Linux/macOS intercept DOM drag events)
let nativeDragActive = false;
/**
 * Cleans up native drag state and hover effects.
 * Called on drop or when drag leaves the window.
 */
function cleanupNativeDrag() {
    nativeDragActive = false;
    if (currentDropTarget) {
        currentDropTarget.classList.remove(DROP_TARGET_ACTIVE_CLASS);
        currentDropTarget = null;
    }
}
/**
 * Called from Go when a file drag enters the window on Linux/macOS.
 */
function handleDragEnter() {
    var _a, _b;
    // Check if file drops are enabled for this window
    if (((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.flags) === null || _b === void 0 ? void 0 : _b.enableFileDrop) === false) {
        return; // File drops disabled, don't activate drag state
    }
    nativeDragActive = true;
}
/**
 * Called from Go when a file drag leaves the window on Linux/macOS.
 */
function handleDragLeave() {
    cleanupNativeDrag();
}
/**
 * Called from Go during file drag to update hover state on Linux/macOS.
 * @param x - X coordinate in CSS pixels
 * @param y - Y coordinate in CSS pixels
 */
function handleDragOver(x, y) {
    var _a, _b;
    if (!nativeDragActive)
        return;
    // Check if file drops are enabled for this window
    if (((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.flags) === null || _b === void 0 ? void 0 : _b.enableFileDrop) === false) {
        return; // File drops disabled, don't show hover effects
    }
    const targetElement = document.elementFromPoint(x, y);
    const dropTarget = getDropTargetElement(targetElement);
    if (currentDropTarget && currentDropTarget !== dropTarget) {
        currentDropTarget.classList.remove(DROP_TARGET_ACTIVE_CLASS);
    }
    if (dropTarget) {
        dropTarget.classList.add(DROP_TARGET_ACTIVE_CLASS);
        currentDropTarget = dropTarget;
    }
    else {
        currentDropTarget = null;
    }
}
// Private field names.
const callerSym = Symbol("caller");
class Window {
    /**
     * Initialises a window object with the specified name.
     *
     * @private
     * @param name - The name of the target window.
     */
    constructor(name = '') {
        this[callerSym] = newRuntimeCaller(objectNames.Window, name);
        // bind instance method to make them easily usable in event handlers
        for (const method of Object.getOwnPropertyNames(Window.prototype)) {
            if (method !== "constructor"
                && typeof this[method] === "function") {
                this[method] = this[method].bind(this);
            }
        }
    }
    /**
     * Gets the specified window.
     *
     * @param name - The name of the window to get.
     * @returns The corresponding window object.
     */
    Get(name) {
        return new Window(name);
    }
    /**
     * Returns the absolute position of the window.
     *
     * @returns The current absolute position of the window.
     */
    Position() {
        return this[callerSym](PositionMethod);
    }
    /**
     * Centers the window on the screen.
     */
    Center() {
        return this[callerSym](CenterMethod);
    }
    /**
     * Closes the window.
     */
    Close() {
        return this[callerSym](CloseMethod);
    }
    /**
     * Disables min/max size constraints.
     */
    DisableSizeConstraints() {
        return this[callerSym](DisableSizeConstraintsMethod);
    }
    /**
     * Enables min/max size constraints.
     */
    EnableSizeConstraints() {
        return this[callerSym](EnableSizeConstraintsMethod);
    }
    /**
     * Focuses the window.
     */
    Focus() {
        return this[callerSym](FocusMethod);
    }
    /**
     * Forces the window to reload the page assets.
     */
    ForceReload() {
        return this[callerSym](ForceReloadMethod);
    }
    /**
     * Switches the window to fullscreen mode.
     */
    Fullscreen() {
        return this[callerSym](FullscreenMethod);
    }
    /**
     * Returns the screen that the window is on.
     *
     * @returns The screen the window is currently on.
     */
    GetScreen() {
        return this[callerSym](GetScreenMethod);
    }
    /**
     * Returns the current zoom level of the window.
     *
     * @returns The current zoom level.
     */
    GetZoom() {
        return this[callerSym](GetZoomMethod);
    }
    /**
     * Returns the height of the window.
     *
     * @returns The current height of the window.
     */
    Height() {
        return this[callerSym](HeightMethod);
    }
    /**
     * Hides the window.
     */
    Hide() {
        return this[callerSym](HideMethod);
    }
    /**
     * Returns true if the window is focused.
     *
     * @returns Whether the window is currently focused.
     */
    IsFocused() {
        return this[callerSym](IsFocusedMethod);
    }
    /**
     * Returns true if the window is fullscreen.
     *
     * @returns Whether the window is currently fullscreen.
     */
    IsFullscreen() {
        return this[callerSym](IsFullscreenMethod);
    }
    /**
     * Returns true if the window is maximised.
     *
     * @returns Whether the window is currently maximised.
     */
    IsMaximised() {
        return this[callerSym](IsMaximisedMethod);
    }
    /**
     * Returns true if the window is minimised.
     *
     * @returns Whether the window is currently minimised.
     */
    IsMinimised() {
        return this[callerSym](IsMinimisedMethod);
    }
    /**
     * Maximises the window.
     */
    Maximise() {
        return this[callerSym](MaximiseMethod);
    }
    /**
     * Minimises the window.
     */
    Minimise() {
        return this[callerSym](MinimiseMethod);
    }
    /**
     * Returns the name of the window.
     *
     * @returns The name of the window.
     */
    Name() {
        return this[callerSym](NameMethod);
    }
    /**
     * Opens the development tools pane.
     */
    OpenDevTools() {
        return this[callerSym](OpenDevToolsMethod);
    }
    /**
     * Returns the relative position of the window to the screen.
     *
     * @returns The current relative position of the window.
     */
    RelativePosition() {
        return this[callerSym](RelativePositionMethod);
    }
    /**
     * Reloads the page assets.
     */
    Reload() {
        return this[callerSym](ReloadMethod);
    }
    /**
     * Returns true if the window is resizable.
     *
     * @returns Whether the window is currently resizable.
     */
    Resizable() {
        return this[callerSym](ResizableMethod);
    }
    /**
     * Restores the window to its previous state if it was previously minimised, maximised or fullscreen.
     */
    Restore() {
        return this[callerSym](RestoreMethod);
    }
    /**
     * Sets the absolute position of the window.
     *
     * @param x - The desired horizontal absolute position of the window.
     * @param y - The desired vertical absolute position of the window.
     */
    SetPosition(x, y) {
        return this[callerSym](SetPositionMethod, { x, y });
    }
    /**
     * Sets the window to be always on top.
     *
     * @param alwaysOnTop - Whether the window should stay on top.
     */
    SetAlwaysOnTop(alwaysOnTop) {
        return this[callerSym](SetAlwaysOnTopMethod, { alwaysOnTop });
    }
    /**
     * Sets the background colour of the window.
     *
     * @param r - The desired red component of the window background.
     * @param g - The desired green component of the window background.
     * @param b - The desired blue component of the window background.
     * @param a - The desired alpha component of the window background.
     */
    SetBackgroundColour(r, g, b, a) {
        return this[callerSym](SetBackgroundColourMethod, { r, g, b, a });
    }
    /**
     * Removes the window frame and title bar.
     *
     * @param frameless - Whether the window should be frameless.
     */
    SetFrameless(frameless) {
        return this[callerSym](SetFramelessMethod, { frameless });
    }
    /**
     * Disables the system fullscreen button.
     *
     * @param enabled - Whether the fullscreen button should be enabled.
     */
    SetFullscreenButtonEnabled(enabled) {
        return this[callerSym](SetFullscreenButtonEnabledMethod, { enabled });
    }
    /**
     * Sets the maximum size of the window.
     *
     * @param width - The desired maximum width of the window.
     * @param height - The desired maximum height of the window.
     */
    SetMaxSize(width, height) {
        return this[callerSym](SetMaxSizeMethod, { width, height });
    }
    /**
     * Sets the minimum size of the window.
     *
     * @param width - The desired minimum width of the window.
     * @param height - The desired minimum height of the window.
     */
    SetMinSize(width, height) {
        return this[callerSym](SetMinSizeMethod, { width, height });
    }
    /**
     * Sets the relative position of the window to the screen.
     *
     * @param x - The desired horizontal relative position of the window.
     * @param y - The desired vertical relative position of the window.
     */
    SetRelativePosition(x, y) {
        return this[callerSym](SetRelativePositionMethod, { x, y });
    }
    /**
     * Sets whether the window is resizable.
     *
     * @param resizable - Whether the window should be resizable.
     */
    SetResizable(resizable) {
        return this[callerSym](SetResizableMethod, { resizable });
    }
    /**
     * Sets the size of the window.
     *
     * @param width - The desired width of the window.
     * @param height - The desired height of the window.
     */
    SetSize(width, height) {
        return this[callerSym](SetSizeMethod, { width, height });
    }
    /**
     * Sets the title of the window.
     *
     * @param title - The desired title of the window.
     */
    SetTitle(title) {
        return this[callerSym](SetTitleMethod, { title });
    }
    /**
     * Sets the zoom level of the window.
     *
     * @param zoom - The desired zoom level.
     */
    SetZoom(zoom) {
        return this[callerSym](SetZoomMethod, { zoom });
    }
    /**
     * Shows the window.
     */
    Show() {
        return this[callerSym](ShowMethod);
    }
    /**
     * Returns the size of the window.
     *
     * @returns The current size of the window.
     */
    Size() {
        return this[callerSym](SizeMethod);
    }
    /**
     * Toggles the window between fullscreen and normal.
     */
    ToggleFullscreen() {
        return this[callerSym](ToggleFullscreenMethod);
    }
    /**
     * Toggles the window between maximised and normal.
     */
    ToggleMaximise() {
        return this[callerSym](ToggleMaximiseMethod);
    }
    /**
     * Toggles the window between frameless and normal.
     */
    ToggleFrameless() {
        return this[callerSym](ToggleFramelessMethod);
    }
    /**
     * Un-fullscreens the window.
     */
    UnFullscreen() {
        return this[callerSym](UnFullscreenMethod);
    }
    /**
     * Un-maximises the window.
     */
    UnMaximise() {
        return this[callerSym](UnMaximiseMethod);
    }
    /**
     * Un-minimises the window.
     */
    UnMinimise() {
        return this[callerSym](UnMinimiseMethod);
    }
    /**
     * Returns the width of the window.
     *
     * @returns The current width of the window.
     */
    Width() {
        return this[callerSym](WidthMethod);
    }
    /**
     * Zooms the window.
     */
    Zoom() {
        return this[callerSym](ZoomMethod);
    }
    /**
     * Increases the zoom level of the webview content.
     */
    ZoomIn() {
        return this[callerSym](ZoomInMethod);
    }
    /**
     * Decreases the zoom level of the webview content.
     */
    ZoomOut() {
        return this[callerSym](ZoomOutMethod);
    }
    /**
     * Resets the zoom level of the webview content.
     */
    ZoomReset() {
        return this[callerSym](ZoomResetMethod);
    }
    /**
     * Handles file drops originating from platform-specific code (e.g., macOS/Linux native drag-and-drop).
     * Gathers information about the drop target element and sends it back to the Go backend.
     *
     * @param filenames - An array of file paths (strings) that were dropped.
     * @param x - The x-coordinate of the drop event, in logical (CSS) pixels relative to the webview.
     * @param y - The y-coordinate of the drop event, in logical (CSS) pixels relative to the webview.
     */
    HandlePlatformFileDrop(filenames, x, y) {
        var _a, _b;
        // Check if file drops are enabled for this window
        if (((_b = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.flags) === null || _b === void 0 ? void 0 : _b.enableFileDrop) === false) {
            return; // File drops disabled, ignore the drop
        }
        const element = document.elementFromPoint(x, y);
        const dropTarget = getDropTargetElement(element);
        if (!dropTarget) {
            // Drop was not on a designated drop target - ignore
            return;
        }
        const elementDetails = {
            id: dropTarget.id,
            classList: Array.from(dropTarget.classList),
            attributes: {},
        };
        for (let i = 0; i < dropTarget.attributes.length; i++) {
            const attr = dropTarget.attributes[i];
            elementDetails.attributes[attr.name] = attr.value;
        }
        const payload = {
            filenames,
            x,
            y,
            elementDetails,
        };
        this[callerSym](FilesDropped, payload);
        // Clean up native drag state after drop
        cleanupNativeDrag();
    }
    /**
     * Moves the window to the center of the specified screen's work area.
     *
     * @param screenID - The ID of the target screen.
     */
    SetScreen(screenID) {
        return this[callerSym](SetScreenMethod, { screenID });
    }
    /* Triggers Windows 11 Snap Assist feature (Windows only).
     * This is equivalent to pressing Win+Z and shows snap layout options.
     */
    SnapAssist() {
        return this[callerSym](SnapAssistMethod);
    }
    /**
     * Opens the print dialog for the window.
     */
    Print() {
        return this[callerSym](PrintMethod);
    }
}
/**
 * The window within which the script is running.
 */
const thisWindow = new Window('');
/**
 * Sets up global drag and drop event listeners for file drops.
 * Handles visual feedback (hover state) and file drop processing.
 */
function setupDropTargetListeners() {
    const docElement = document.documentElement;
    let dragEnterCounter = 0;
    docElement.addEventListener('dragenter', (event) => {
        var _a, _b, _c;
        if (!((_a = event.dataTransfer) === null || _a === void 0 ? void 0 : _a.types.includes('Files'))) {
            return; // Only handle file drags, let other drags pass through
        }
        event.preventDefault(); // Always prevent default to stop browser navigation
        // On Windows, check if file drops are enabled for this window
        if (((_c = (_b = window._wails) === null || _b === void 0 ? void 0 : _b.flags) === null || _c === void 0 ? void 0 : _c.enableFileDrop) === false) {
            event.dataTransfer.dropEffect = 'none'; // Show "no drop" cursor
            return; // File drops disabled, don't show hover effects
        }
        dragEnterCounter++;
        const targetElement = document.elementFromPoint(event.clientX, event.clientY);
        const dropTarget = getDropTargetElement(targetElement);
        // Update hover state
        if (currentDropTarget && currentDropTarget !== dropTarget) {
            currentDropTarget.classList.remove(DROP_TARGET_ACTIVE_CLASS);
        }
        if (dropTarget) {
            dropTarget.classList.add(DROP_TARGET_ACTIVE_CLASS);
            event.dataTransfer.dropEffect = 'copy';
            currentDropTarget = dropTarget;
        }
        else {
            event.dataTransfer.dropEffect = 'none';
            currentDropTarget = null;
        }
    }, false);
    docElement.addEventListener('dragover', (event) => {
        var _a, _b, _c;
        if (!((_a = event.dataTransfer) === null || _a === void 0 ? void 0 : _a.types.includes('Files'))) {
            return; // Only handle file drags
        }
        event.preventDefault(); // Always prevent default to stop browser navigation
        // On Windows, check if file drops are enabled for this window
        if (((_c = (_b = window._wails) === null || _b === void 0 ? void 0 : _b.flags) === null || _c === void 0 ? void 0 : _c.enableFileDrop) === false) {
            event.dataTransfer.dropEffect = 'none'; // Show "no drop" cursor
            return; // File drops disabled, don't show hover effects
        }
        // Update drop target as cursor moves
        const targetElement = document.elementFromPoint(event.clientX, event.clientY);
        const dropTarget = getDropTargetElement(targetElement);
        if (currentDropTarget && currentDropTarget !== dropTarget) {
            currentDropTarget.classList.remove(DROP_TARGET_ACTIVE_CLASS);
        }
        if (dropTarget) {
            if (!dropTarget.classList.contains(DROP_TARGET_ACTIVE_CLASS)) {
                dropTarget.classList.add(DROP_TARGET_ACTIVE_CLASS);
            }
            event.dataTransfer.dropEffect = 'copy';
            currentDropTarget = dropTarget;
        }
        else {
            event.dataTransfer.dropEffect = 'none';
            currentDropTarget = null;
        }
    }, false);
    docElement.addEventListener('dragleave', (event) => {
        var _a, _b, _c;
        if (!((_a = event.dataTransfer) === null || _a === void 0 ? void 0 : _a.types.includes('Files'))) {
            return;
        }
        event.preventDefault(); // Always prevent default to stop browser navigation
        // On Windows, check if file drops are enabled for this window
        if (((_c = (_b = window._wails) === null || _b === void 0 ? void 0 : _b.flags) === null || _c === void 0 ? void 0 : _c.enableFileDrop) === false) {
            return;
        }
        // On Linux/WebKitGTK and macOS, dragleave fires immediately with relatedTarget=null when native
        // drag handling is involved. Ignore these spurious events - we'll clean up on drop instead.
        if (event.relatedTarget === null) {
            return;
        }
        dragEnterCounter--;
        if (dragEnterCounter === 0 ||
            (currentDropTarget && !currentDropTarget.contains(event.relatedTarget))) {
            if (currentDropTarget) {
                currentDropTarget.classList.remove(DROP_TARGET_ACTIVE_CLASS);
                currentDropTarget = null;
            }
            dragEnterCounter = 0;
        }
    }, false);
    docElement.addEventListener('drop', (event) => {
        var _a, _b, _c;
        if (!((_a = event.dataTransfer) === null || _a === void 0 ? void 0 : _a.types.includes('Files'))) {
            return; // Only handle file drops
        }
        event.preventDefault(); // Always prevent default to stop browser navigation
        // On Windows, check if file drops are enabled for this window
        if (((_c = (_b = window._wails) === null || _b === void 0 ? void 0 : _b.flags) === null || _c === void 0 ? void 0 : _c.enableFileDrop) === false) {
            return;
        }
        dragEnterCounter = 0;
        if (currentDropTarget) {
            currentDropTarget.classList.remove(DROP_TARGET_ACTIVE_CLASS);
            currentDropTarget = null;
        }
        // On Windows, handle file drops via JavaScript
        // On macOS/Linux, native code will call HandlePlatformFileDrop
        if (canResolveFilePaths()) {
            const files = [];
            if (event.dataTransfer.items) {
                for (const item of event.dataTransfer.items) {
                    if (item.kind === 'file') {
                        const file = item.getAsFile();
                        if (file)
                            files.push(file);
                    }
                }
            }
            else if (event.dataTransfer.files) {
                for (const file of event.dataTransfer.files) {
                    files.push(file);
                }
            }
            if (files.length > 0) {
                resolveFilePaths(event.clientX, event.clientY, files);
            }
        }
    }, false);
}
// Initialize listeners when the script loads
if (typeof window !== "undefined" && typeof document !== "undefined") {
    setupDropTargetListeners();
}

/*
 _     __     _ __
| |  / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
/**
 * Sends an event with the given name and optional data.
 *
 * @param eventName - - The name of the event to send.
 * @param [data=null] - - Optional data to send along with the event.
 */
function sendEvent(eventName, data = null) {
    Emit(eventName, data);
}
/**
 * Calls a method on a specified window.
 *
 * @param windowName - The name of the window to call the method on.
 * @param methodName - The name of the method to call.
 */
function callWindowMethod(windowName, methodName) {
    const targetWindow = thisWindow.Get(windowName);
    const method = targetWindow[methodName];
    if (typeof method !== "function") {
        console.error(`Window method '${methodName}' not found`);
        return;
    }
    try {
        method.call(targetWindow);
    }
    catch (e) {
        console.error(`Error calling window method '${methodName}': `, e);
    }
}
/**
 * Responds to a triggering event by running appropriate WML actions for the current target.
 */
function onWMLTriggered(ev) {
    const element = ev.currentTarget;
    function runEffect(choice = "Yes") {
        if (choice !== "Yes")
            return;
        const eventType = element.getAttribute('wml-event') || element.getAttribute('data-wml-event');
        const targetWindow = element.getAttribute('wml-target-window') || element.getAttribute('data-wml-target-window') || "";
        const windowMethod = element.getAttribute('wml-window') || element.getAttribute('data-wml-window');
        const url = element.getAttribute('wml-openurl') || element.getAttribute('data-wml-openurl');
        if (eventType !== null)
            sendEvent(eventType);
        if (windowMethod !== null)
            callWindowMethod(targetWindow, windowMethod);
        if (url !== null)
            void OpenURL(url);
    }
    const confirm = element.getAttribute('wml-confirm') || element.getAttribute('data-wml-confirm');
    if (confirm) {
        Question({
            Title: "Confirm",
            Message: confirm,
            Detached: false,
            Buttons: [
                { Label: "Yes" },
                { Label: "No", IsDefault: true }
            ]
        }).then(runEffect);
    }
    else {
        runEffect();
    }
}
// Private field names.
const controllerSym = Symbol("controller");
const triggerMapSym = Symbol("triggerMap");
const elementCountSym = Symbol("elementCount");
/**
 * AbortControllerRegistry does not actually remember active event listeners: instead
 * it ties them to an AbortSignal and uses an AbortController to remove them all at once.
 */
class AbortControllerRegistry {
    constructor() {
        this[controllerSym] = new AbortController();
    }
    /**
     * Returns an options object for addEventListener that ties the listener
     * to the AbortSignal from the current AbortController.
     *
     * @param element - An HTML element
     * @param triggers - The list of active WML trigger events for the specified elements
     */
    set(element, triggers) {
        return { signal: this[controllerSym].signal };
    }
    /**
     * Removes all registered event listeners and resets the registry.
     */
    reset() {
        this[controllerSym].abort();
        this[controllerSym] = new AbortController();
    }
}
/**
 * WeakMapRegistry maps active trigger events to each DOM element through a WeakMap.
 * This ensures that the mapping remains private to this module, while still allowing garbage
 * collection of the involved elements.
 */
class WeakMapRegistry {
    constructor() {
        this[triggerMapSym] = new WeakMap();
        this[elementCountSym] = 0;
    }
    /**
     * Sets active triggers for the specified element.
     *
     * @param element - An HTML element
     * @param triggers - The list of active WML trigger events for the specified element
     */
    set(element, triggers) {
        if (!this[triggerMapSym].has(element)) {
            this[elementCountSym]++;
        }
        this[triggerMapSym].set(element, triggers);
        return {};
    }
    /**
     * Removes all registered event listeners.
     */
    reset() {
        if (this[elementCountSym] <= 0)
            return;
        for (const element of document.body.querySelectorAll('*')) {
            if (this[elementCountSym] <= 0)
                break;
            const triggers = this[triggerMapSym].get(element);
            if (triggers != null) {
                this[elementCountSym]--;
            }
            for (const trigger of triggers || [])
                element.removeEventListener(trigger, onWMLTriggered);
        }
        this[triggerMapSym] = new WeakMap();
        this[elementCountSym] = 0;
    }
}
const triggerRegistry = canAbortListeners() ? new AbortControllerRegistry() : new WeakMapRegistry();
/**
 * Adds event listeners to the specified element.
 */
function addWMLListeners(element) {
    const triggerRegExp = /\S+/g;
    const triggerAttr = (element.getAttribute('wml-trigger') || element.getAttribute('data-wml-trigger') || "click");
    const triggers = [];
    let match;
    while ((match = triggerRegExp.exec(triggerAttr)) !== null)
        triggers.push(match[0]);
    const options = triggerRegistry.set(element, triggers);
    for (const trigger of triggers)
        element.addEventListener(trigger, onWMLTriggered, options);
}
/**
 * Schedules an automatic reload of WML to be performed as soon as the document is fully loaded.
 */
function Enable() {
    whenReady(Reload);
}
/**
 * Reloads the WML page by adding necessary event listeners and browser listeners.
 */
function Reload() {
    triggerRegistry.reset();
    document.body.querySelectorAll('[wml-event], [wml-window], [wml-openurl], [data-wml-event], [data-wml-window], [data-wml-openurl]').forEach(addWMLListeners);
}

const wml = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    Enable,
    Reload
}, Symbol.toStringTag, { value: 'Module' }));

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
/**
 * GoStream — the WebSocket programming model without a listening socket.
 *
 * A WebSocket cannot be spoken over a custom URL scheme, so getting one inside
 * a webview means binding a real TCP port. This speaks the same shape over the
 * asset server the app already serves: Go→JS over one held poll per page, JS→Go
 * over a normal POST.
 *
 * {@link Stream} returns synchronously with `readyState === CONNECTING`, the way
 * `new WebSocket(url)` does, so a connection can be created at module scope:
 *
 * ```js
 * export const Telemetry = Stream("telemetry");   // connects in the background
 * ```
 */
const GENERATION_KEY = "__wails_stream_generation";
const GENERATION_NAME_MARKER = "\u001f__wails_stream_generation__:";
// window.name belongs to the browsing context rather than the Document, so it
// survives a reload even when Web Storage is disabled. Preserve any name the
// application assigned and reserve only a suffix for the Stream generation.
function namedPageGeneration() {
    try {
        const marker = window.name.lastIndexOf(GENERATION_NAME_MARKER);
        if (marker < 0)
            return 0;
        const value = Number(window.name.slice(marker + GENERATION_NAME_MARKER.length));
        return Number.isSafeInteger(value) && value > 0 ? value : 0;
    }
    catch (_a) {
        return 0;
    }
}
function rememberNamedPageGeneration(generation) {
    try {
        const marker = window.name.lastIndexOf(GENERATION_NAME_MARKER);
        const applicationName = marker < 0 ? window.name : window.name.slice(0, marker);
        window.name = applicationName + GENERATION_NAME_MARKER + generation;
    }
    catch (_a) {
        // Some embedded browser policies can deny access to the browsing
        // context name. The time origin remains the last-resort fallback.
    }
}
// Request arrival order is not page order: a request started just before a
// navigation can reach Go after the replacement page's first request. Keep a
// monotonic counter in this top-level browsing context so Go can distinguish
// those page incarnations without trusting server scheduling order.
function nextPageGeneration() {
    if (!hasDOM)
        return 1;
    // Anchor the value to the page's creation time as well as the stored
    // counter. If application code clears sessionStorage, the next reload must
    // still be newer than the generation Go has already retired; restarting
    // from 1 would make every stream request receive 410 until the host exits.
    // Performance.timeOrigin is absent on older WebKit releases that Wails
    // still targets. Date.now keeps those engines on the protocol; the stored
    // counter disambiguates reloads that happen within the same millisecond.
    const origin = typeof performance !== "undefined" && Number.isFinite(performance.timeOrigin)
        ? performance.timeOrigin
        : Date.now();
    const pageTime = Math.max(1, Math.floor(origin * 1000));
    let current = namedPageGeneration();
    try {
        const raw = window.sessionStorage.getItem(GENERATION_KEY);
        const stored = raw === null ? 0 : Number(raw);
        if (Number.isSafeInteger(stored) && stored > current)
            current = stored;
    }
    catch (_a) {
        // Storage can be disabled by policy. window.name supplies the
        // browsing-context counter in that case.
    }
    const next = Number.isSafeInteger(current) && current >= 0 && current < Number.MAX_SAFE_INTEGER
        ? Math.max(current + 1, pageTime)
        : pageTime;
    try {
        window.sessionStorage.setItem(GENERATION_KEY, String(next));
    }
    catch (_b) {
        // The browsing-context fallback below is sufficient when storage is
        // unavailable.
    }
    rememberNamedPageGeneration(next);
    return next;
}
function streamGlobals() {
    const fresh = () => ({
        session: nanoid(),
        generation: nextPageGeneration(),
        nextConnID: 1,
        connections: new Map(),
        polling: false,
    });
    if (!hasDOM)
        return fresh();
    const w = window._wails = window._wails || {};
    return (w.__stream = w.__stream || fresh());
}
const G = streamGlobals();
const HDR_SESSION = "x-wails-stream-session";
const HDR_GENERATION = "x-wails-stream-generation";
const HDR_CONN = "x-wails-stream-conn";
const HDR_KIND = "x-wails-stream-kind";
const HDR_NAME = "x-wails-stream-name";
const HDR_CHUNK = "x-wails-stream-chunk";
const HDR_CHUNK_INDEX = "x-wails-stream-chunk-index";
const HDR_CHUNK_TOTAL = "x-wails-stream-chunk-total";
const HDR_BATCH = "x-wails-stream-batch";
const KIND_DATA = 0;
const KIND_OPEN = 1;
const KIND_CLOSE = 2;
const KIND_ERROR = 3;
// Matches the runtime's own limit: stay under WebView2's ~2MB request body
// buffering limit in WebResourceRequested.
const CHUNK_THRESHOLD = 512 * 1024;
const MAX_BATCH_FRAMES = 4096;
// Backoff floor and ceiling for a failing poll. This is the "reasonable lower
// limit" on polling — an error backoff, not a steady-state interval. In normal
// operation the poll re-issues immediately, because the server hold has already
// provided whatever delay was appropriate.
const BACKOFF_MIN = 250;
const BACKOFF_MAX = 5000;
const textEncoder = new TextEncoder();
function streamURL(endpoint) {
    return window.location.origin + "/wails/stream/" + endpoint;
}
class StreamRequestCancelled extends Error {
    constructor() {
        super("stream request cancelled");
        this.name = "AbortError";
    }
}
function sleep(ms, signal) {
    if (!signal)
        return new Promise((resolve) => setTimeout(resolve, ms));
    if (signal.aborted)
        return Promise.reject(new StreamRequestCancelled());
    return new Promise((resolve, reject) => {
        const onAbort = () => {
            clearTimeout(timer);
            reject(new StreamRequestCancelled());
        };
        const timer = setTimeout(() => {
            signal.removeEventListener("abort", onAbort);
            resolve();
        }, ms);
        signal.addEventListener("abort", onAbort, { once: true });
    });
}
/**
 * A stream connection. Implements the useful subset of the `WebSocket`
 * interface, so the same application code works against a real WebSocket in
 * server builds.
 *
 * One deliberate divergence from the standard: `binaryType` defaults to
 * `"arraybuffer"` rather than `"blob"`, because stream frames are always
 * binary and a Blob would force an extra async hop to read every message.
 * Setting it to `"blob"` behaves as the standard describes.
 */
class WailsSocket extends EventTarget {
    /** Bytes queued by send() that have not yet reached Go. */
    get bufferedAmount() {
        return this._buffered;
    }
    constructor(name) {
        super();
        this.CONNECTING = 0;
        this.OPEN = 1;
        this.CLOSING = 2;
        this.CLOSED = 3;
        /** Always empty: subprotocols and extensions are not negotiated. */
        this.protocol = "";
        this.extensions = "";
        this.binaryType = "arraybuffer";
        this.readyState = WailsSocket.CONNECTING;
        // Declared for the type; the constructor replaces each with an accessor
        // that registers a real listener. Calling them directly instead would make
        // any wrapper (see JSONStream) receive both the raw and the decoded event.
        this.onopen = null;
        this.onmessage = null;
        this.onclose = null;
        this.onerror = null;
        /**
         * @internal Applied to every inbound payload before dispatch. JSONStream
         * replaces it, so `onmessage` and `addEventListener("message", …)` see the
         * same decoded value — intercepting only `onmessage` made the two disagree.
         */
        this._decode = (payload) => payload;
        this._buffered = 0;
        // Sends are serialised per connection: concurrent fetch() POSTs do not
        // preserve order, and Go relies on send order being the order it observes.
        this._chain = Promise.resolve();
        this._pending = [];
        this._flushing = false;
        this._openAbort = new AbortController();
        this._sendAbort = new AbortController();
        this.name = name;
        this._id = G.nextConnID++;
        this.url = hasDOM ? streamURL("poll") + "#" + encodeURIComponent(name) : "";
        for (const type of ["open", "message", "close", "error"]) {
            defineHandlerProperty(this, type);
        }
        G.connections.set(this._id, this);
        // Fire and forget: the ack arrives as an open frame on the poll, which
        // is what moves readyState to OPEN.
        this._chain = this._chain.then(() => postFrame(this._id, KIND_OPEN, new Uint8Array(0), name, this._openAbort.signal)).catch((err) => {
            this._fail(err);
        });
        startPolling();
    }
    /**
     * Send a frame to Go. Accepts anything a WebSocket does; strings are
     * encoded as UTF-8, since Go receives every frame as a byte slice.
     */
    send(data) {
        if (this.readyState === WailsSocket.CONNECTING) {
            // Matches the WebSocket specification.
            throw new DOMException("Still in CONNECTING state.", "InvalidStateError");
        }
        if (this.readyState !== WailsSocket.OPEN) {
            return;
        }
        // Resolve now rather than inside the chain. Mutable binary inputs are
        // copied synchronously so send() snapshots their bytes like a native
        // WebSocket, even when a batch waits behind an in-flight request. A
        // Blob is immutable and is therefore safe to read asynchronously once.
        const immediate = toBytesSync(data);
        const snapshot = immediate
            ? Promise.resolve(immediate)
            : toBytes(data, this._sendAbort.signal);
        // close() may discard this promise before the flush has dequeued it.
        // Attach a rejection observer immediately so cancelling an asynchronous
        // Blob read cannot become an unhandled rejection; Promise.all still
        // observes the original rejection when the flush already owns it.
        void snapshot.catch(() => { });
        // A Blob cannot be converted synchronously, but Blob.size is available
        // now, so its bytes are still counted the moment send() returns. Waiting
        // for arrayBuffer() to resolve let a large Blob slip past code using
        // bufferedAmount for backpressure.
        const blobSize = !immediate && typeof Blob !== "undefined" && data instanceof Blob ? data.size : 0;
        if (blobSize) {
            this._buffered += blobSize;
        }
        // Account for the bytes now, not when the chain reaches them. Reporting
        // zero while frames wait behind an in-flight batch would tell an
        // application using bufferedAmount for backpressure that it may keep
        // sending.
        if (immediate) {
            this._buffered += immediate.byteLength;
        }
        this._pending.push(snapshot);
        // Queue rather than post. Whatever accumulates while a request is in
        // flight goes out together in the next one, so the per-request cost —
        // a scheme-handler round trip, about eleven cgo calls on macOS — is
        // divided across the batch. Under light load a batch is one frame and
        // this behaves exactly as before; the batching only appears when the
        // sender is outrunning the transport, which is when it is needed.
        if (this._flushing)
            return;
        this._flushing = true;
        this._chain = this._chain.then(async () => {
            try {
                while (this._pending.length > 0) {
                    // Bound the work and temporary promise array for one pass.
                    // postBatch applies the wire-size bound after resolution.
                    const queued = this._pending.splice(0, MAX_BATCH_FRAMES);
                    const batch = await Promise.all(queued);
                    // A remote close may arrive while a Blob is being read.
                    // The connection is already gone in that case, so do not
                    // issue a late POST for bytes the peer can no longer take.
                    if (this.readyState === WailsSocket.CLOSED) {
                        break;
                    }
                    const total = batch.reduce((n, b) => n + b.byteLength, 0);
                    try {
                        await postBatch(this._id, batch, this._sendAbort.signal);
                    }
                    finally {
                        // _closed resets the counter immediately. A request
                        // already in flight may finish afterwards, and must
                        // not drive bufferedAmount below zero.
                        this._buffered = Math.max(0, this._buffered - total);
                    }
                }
            }
            finally {
                this._flushing = false;
            }
        }).catch((err) => {
            this._flushing = false;
            this._fail(err);
        });
    }
    /** Close the connection. Go's handler sees Receive fail and returns. */
    close(code = 1000, reason = "") {
        if (this.readyState === WailsSocket.CLOSING || this.readyState === WailsSocket.CLOSED) {
            return;
        }
        this.readyState = WailsSocket.CLOSING;
        this._pending.length = 0;
        this._buffered = 0;
        this._openAbort.abort();
        // A data frame waiting for receiver capacity must not prevent the
        // reserved close control from ever reaching Go. Cancel only the data
        // retry path; the chain below still orders the close after that path
        // has unwound, preserving normal send-before-close ordering.
        this._sendAbort.abort();
        this._chain = this._chain.then(() => postFrame(this._id, KIND_CLOSE, new Uint8Array(0))).catch(() => {
            // The peer is already gone; the local close below is what matters.
        }).then(() => {
            this._closed(code, reason, true);
        });
    }
    /** @internal Called when the open frame comes back from Go. */
    _opened() {
        if (this.readyState !== WailsSocket.CONNECTING)
            return;
        this.readyState = WailsSocket.OPEN;
        this.dispatchEvent(new Event("open"));
    }
    /** @internal Called for each data frame addressed to this connection. */
    _message(payload) {
        if (this.readyState !== WailsSocket.OPEN)
            return;
        let data;
        try {
            data = this._decode(payload);
        }
        catch (_a) {
            this.dispatchEvent(new Event("error"));
            return;
        }
        if (data === payload && this.binaryType === "blob") {
            data = new Blob([payload]);
        }
        this.dispatchEvent(new MessageEvent("message", { data }));
    }
    /** @internal */
    _fail(err) {
        // An in-flight send can reject after a clean close has already arrived.
        // The socket's lifecycle is complete then: emitting error after close
        // reverses the WebSocket event order and reports a false failure.
        if (this.readyState === WailsSocket.CLOSED || this.readyState === WailsSocket.CLOSING)
            return;
        this.dispatchEvent(new Event("error"));
        // 1006: closed abnormally, no close frame. Same code a real WebSocket
        // reports when the connection drops without a handshake.
        this._closed(1006, err instanceof Error ? err.message : String(err), false);
    }
    /** @internal */
    _closed(code, reason, wasClean) {
        var _a;
        if (this.readyState === WailsSocket.CLOSED)
            return;
        this.readyState = WailsSocket.CLOSED;
        this._openAbort.abort();
        this._sendAbort.abort();
        G.connections.delete(this._id);
        if (G.connections.size === 0)
            (_a = G.pollAbort) === null || _a === void 0 ? void 0 : _a.abort();
        this._pending.length = 0;
        this._buffered = 0;
        const ev = typeof CloseEvent === "function"
            ? new CloseEvent("close", { code, reason, wasClean })
            : Object.assign(new Event("close"), { code, reason, wasClean });
        this.dispatchEvent(ev);
    }
}
WailsSocket.CONNECTING = 0;
WailsSocket.OPEN = 1;
WailsSocket.CLOSING = 2;
WailsSocket.CLOSED = 3;
/**
 * Connect to a stream declared in Go with `app.HandleStream(name, handler)`.
 *
 * Returns immediately with `readyState === CONNECTING`; listen for `open`, or
 * just call {@link WailsSocket.send} once open. Creating a connection at module
 * scope is supported and is the intended shape for generated bindings.
 */
function Stream(name) {
    var _a;
    // Server builds install a factory returning a real WebSocket, since there
    // is a listener there to upgrade on and nothing to emulate. Both objects
    // present the same interface, so nothing above this line cares which it is.
    if (hasDOM) {
        const factory = (_a = window._wails) === null || _a === void 0 ? void 0 : _a.streamFactory;
        if (typeof factory === "function") {
            return factory(name);
        }
    }
    return new WailsSocket(name);
}
// Defines an `on<type>` property that registers and unregisters a real event
// listener, the way the DOM defines them. Assigning replaces the previous
// handler; reading returns it.
function defineHandlerProperty(target, type) {
    let current = null;
    Object.defineProperty(target, "on" + type, {
        get: () => current,
        set(fn) {
            if (current)
                target.removeEventListener(type, current);
            current = typeof fn === "function" ? fn : null;
            if (current)
                target.addEventListener(type, current);
        },
        configurable: true,
        enumerable: true,
    });
}
/**
 * A {@link Stream} that speaks objects instead of bytes.
 *
 * `send(value)` marshals with `JSON.stringify`, and `ev.data` in an `onmessage`
 * handler is the parsed object rather than an `ArrayBuffer`. Pairs with
 * `StreamConn.SendJSON` / `ReceiveJSON` on the Go side.
 *
 * ```js
 * const s = JSONStream("telemetry");
 * s.onmessage = (ev) => console.log(ev.data.temperature);
 * s.onopen    = () => s.send({ subscribe: "sensors" });
 * ```
 *
 * A frame that is not valid JSON raises an `error` event and is dropped, rather
 * than throwing from the poll loop and taking the connection down with it.
 */
function JSONStream(name) {
    const socket = Stream(name);
    const decoder = new TextDecoder();
    const parse = (payload) => JSON.parse(typeof payload === "string" ? payload : decoder.decode(payload));
    if (socket instanceof WailsSocket) {
        // Decoding through the hook rather than by wrapping onmessage means
        // addEventListener listeners see the parsed object too.
        socket._decode = (payload) => parse(payload);
    }
    else {
        // Server builds get a native WebSocket, whose dispatch never consults
        // _decode. Patch both listener styles on this instance so JSONStream
        // means the same thing on either transport, which is the point of the
        // shared API.
        const native = socket;
        native.binaryType = "arraybuffer";
        const wrapped = new WeakMap();
        const decodedEvents = new WeakMap();
        const add = native.addEventListener.bind(native);
        const remove = native.removeEventListener.bind(native);
        const decodeEvent = (ev) => {
            var _a;
            if (decodedEvents.has(ev))
                return (_a = decodedEvents.get(ev)) !== null && _a !== void 0 ? _a : null;
            try {
                const value = parse(ev.data);
                const decoded = new MessageEvent("message", { data: value });
                decodedEvents.set(ev, decoded);
                return decoded;
            }
            catch (_b) {
                decodedEvents.set(ev, null);
                native.dispatchEvent(new Event("error"));
                return null;
            }
        };
        const decode = (listener) => {
            const existing = wrapped.get(listener);
            if (existing)
                return existing;
            const fn = (ev) => {
                const decoded = decodeEvent(ev);
                if (!decoded)
                    return;
                if (typeof listener === "function")
                    listener.call(native, decoded);
                else
                    listener.handleEvent(decoded);
            };
            wrapped.set(listener, fn);
            return fn;
        };
        native.addEventListener = ((type, listener, opts) => {
            add(type, type === "message" && listener ? decode(listener) : listener, opts);
        });
        native.removeEventListener = ((type, listener, opts) => {
            const fn = type === "message" && listener ? wrapped.get(listener) : undefined;
            remove(type, fn !== null && fn !== void 0 ? fn : listener, opts);
        });
        let handler = null;
        Object.defineProperty(native, "onmessage", {
            get: () => handler,
            set(fn) {
                if (handler)
                    native.removeEventListener("message", handler);
                handler = typeof fn === "function" ? fn : null;
                if (handler)
                    native.addEventListener("message", handler);
            },
            configurable: true,
            enumerable: true,
        });
    }
    const send = socket.send.bind(socket);
    socket.send = (value) => send(JSON.stringify(value));
    return socket;
}
// Synchronous conversion for everything but a Blob. Avoids a promise per send
// and, more importantly, lets bufferedAmount be exact the moment send() returns.
function toBytesSync(data) {
    if (typeof data === "string") {
        return textEncoder.encode(data);
    }
    if (typeof Blob !== "undefined" && data instanceof Blob) {
        return null;
    }
    if (ArrayBuffer.isView(data)) {
        return new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice();
    }
    return new Uint8Array(data).slice();
}
function abortable(promise, signal) {
    if (!signal)
        return promise;
    if (signal.aborted)
        return Promise.reject(new StreamRequestCancelled());
    return new Promise((resolve, reject) => {
        const onAbort = () => reject(new StreamRequestCancelled());
        signal.addEventListener("abort", onAbort, { once: true });
        promise.then((value) => {
            signal.removeEventListener("abort", onAbort);
            resolve(value);
        }, (err) => {
            signal.removeEventListener("abort", onAbort);
            reject(err);
        });
    });
}
async function toBytes(data, signal) {
    if (typeof data === "string") {
        return textEncoder.encode(data);
    }
    if (typeof Blob !== "undefined" && data instanceof Blob) {
        return new Uint8Array(await abortable(data.arrayBuffer(), signal));
    }
    if (ArrayBuffer.isView(data)) {
        return new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice();
    }
    return new Uint8Array(data).slice();
}
async function postFrame(connID, kind, body, name, signal) {
    const headers = {
        [HDR_SESSION]: G.session,
        [HDR_GENERATION]: String(G.generation),
        [HDR_CONN]: String(connID),
        [HDR_KIND]: String(kind),
        "Content-Type": "application/octet-stream",
    };
    if (name !== undefined) {
        headers[HDR_NAME] = name;
    }
    if (body.byteLength <= CHUNK_THRESHOLD) {
        await postWithRetry(headers, body, signal);
        return;
    }
    // Split oversized frames the same way the runtime splits oversized calls.
    const chunkID = nanoid();
    const total = Math.ceil(body.byteLength / CHUNK_THRESHOLD);
    for (let i = 0; i < total; i++) {
        const slice = body.subarray(i * CHUNK_THRESHOLD, (i + 1) * CHUNK_THRESHOLD);
        await postWithRetry(Object.assign(Object.assign({}, headers), { [HDR_CHUNK]: chunkID, [HDR_CHUNK_INDEX]: String(i), [HDR_CHUNK_TOTAL]: String(total) }), slice, signal);
    }
}
// A 429 means the Go handler has not taken delivery of what is already queued.
// Retrying the same frame keeps ordering (the send chain has not moved on) and
// leaves the request slot free, which is what stops a backed-up connection from
// starving the window's poll.
async function postWithRetry(headers, body, signal) {
    // Never retry with zero delay. The receiver being behind is a condition
    // that takes time to clear, and an immediate retry is a busy loop of
    // fetches — each one a scheme-handler round trip, and on the host a cgo
    // call. Start at 1 ms and ramp.
    let wait = 1;
    for (;;) {
        if (signal === null || signal === void 0 ? void 0 : signal.aborted)
            throw new StreamRequestCancelled();
        const resp = await fetch(streamURL("send"), {
            method: "POST",
            headers,
            body: body,
            signal,
        });
        if (resp.ok)
            return;
        if (resp.status !== 429) {
            throw new Error(await resp.text());
        }
        await sleep(wait, signal);
        wait = Math.min(wait * 2, 50);
    }
}
// postBatch sends several data frames for one connection in bounded requests.
// Body: count u32, then count x ( len u32 | payload ). The combined body stays
// within CHUNK_THRESHOLD: several individually small frames must not recreate
// the WebView2 body-size problem that chunking single large frames avoids.
async function postBatch(connID, frames, signal) {
    let start = 0;
    while (start < frames.length) {
        if (frames[start].byteLength > CHUNK_THRESHOLD) {
            await postFrame(connID, KIND_DATA, frames[start], undefined, signal);
            start++;
            continue;
        }
        let end = start;
        let size = 4; // frame count
        while (end < frames.length && end - start < MAX_BATCH_FRAMES) {
            const frame = frames[end];
            if (frame.byteLength > CHUNK_THRESHOLD || size + 4 + frame.byteLength > CHUNK_THRESHOLD) {
                break;
            }
            size += 4 + frame.byteLength;
            end++;
        }
        // A near-threshold frame fits as a normal POST body but not inside a
        // batch once its count and length headers are included.
        if (end === start) {
            await postFrame(connID, KIND_DATA, frames[start], undefined, signal);
            start++;
            continue;
        }
        const group = frames.slice(start, end);
        if (group.length === 1) {
            await postFrame(connID, KIND_DATA, group[0], undefined, signal);
        }
        else {
            await postBatchGroup(connID, group, signal);
        }
        start = end;
    }
}
async function postBatchGroup(connID, frames, signal) {
    var _a;
    if (frames.length === 0 || frames.length > MAX_BATCH_FRAMES) {
        throw new Error("invalid stream batch size");
    }
    let body = buildBatch(frames);
    let sent = 0;
    let wait = 1;
    for (;;) {
        if (signal === null || signal === void 0 ? void 0 : signal.aborted)
            throw new StreamRequestCancelled();
        const resp = await fetch(streamURL("send"), {
            method: "POST",
            headers: {
                [HDR_SESSION]: G.session,
                [HDR_GENERATION]: String(G.generation),
                [HDR_CONN]: String(connID),
                [HDR_KIND]: String(KIND_DATA),
                [HDR_BATCH]: String(frames.length - sent),
                "Content-Type": "application/octet-stream",
            },
            body: body,
            signal,
        });
        if (resp.ok)
            return;
        if (resp.status !== 429) {
            throw new Error(await resp.text());
        }
        // The receiver took a prefix of the batch. Resend only what is left,
        // which keeps ordering without re-delivering anything.
        const accepted = Number((_a = resp.headers.get(HDR_BATCH)) !== null && _a !== void 0 ? _a : 0);
        const remaining = frames.length - sent;
        if (!Number.isInteger(accepted) || accepted < 0 || accepted >= remaining) {
            // Zero is valid (no progress), but an out-of-range acknowledgement
            // is a protocol error. Keep zero on the retry path below.
            if (accepted !== 0)
                throw new Error("invalid stream batch acknowledgement");
        }
        sent += accepted;
        body = buildBatch(frames.slice(sent));
        await sleep(wait, signal);
        wait = Math.min(wait * 2, 50);
    }
}
function buildBatch(frames) {
    let size = 4;
    for (const f of frames)
        size += 4 + f.byteLength;
    const out = new Uint8Array(size);
    const view = new DataView(out.buffer);
    view.setUint32(0, frames.length);
    let off = 4;
    for (const f of frames) {
        view.setUint32(off, f.byteLength);
        off += 4;
        out.set(f, off);
        off += f.byteLength;
    }
    return out;
}
function startPolling() {
    if (G.polling || !hasDOM)
        return;
    G.polling = true;
    void pollLoop();
}
/**
 * One poll for the whole page, shared by every connection.
 *
 * There is no polling interval and nothing adaptive here on purpose. The server
 * holds the request until a frame exists, so delivery latency is already ~0 and
 * a client-side interval could only add to it. Frames that arrive while a
 * response is in flight simply accumulate and ride the next one, which makes
 * the round trip itself the batching window — it widens as load rises without
 * anything having to measure it.
 */
async function pollLoop() {
    let backoff = 0;
    const abort = new AbortController();
    G.pollAbort = abort;
    while (G.connections.size > 0) {
        try {
            const resp = await fetch(streamURL("poll"), {
                method: "GET",
                headers: {
                    [HDR_SESSION]: G.session,
                    [HDR_GENERATION]: String(G.generation),
                },
                cache: "no-store",
                signal: abort.signal,
            });
            if (resp.status === 410) {
                // The session is gone: app shutting down, window closed, or we
                // were reaped as unreachable. Nothing to retry.
                closeAll(1001, "session closed");
                break;
            }
            if (!resp.ok && resp.status !== 204) {
                if (!isRetryablePollStatus(resp.status)) {
                    failAll("stream poll failed: " + resp.status);
                    break;
                }
                throw new Error("retryable stream poll failure: " + resp.status);
            }
            backoff = 0;
            if (resp.status !== 204) {
                let buf;
                try {
                    buf = await resp.arrayBuffer();
                }
                catch (_a) {
                    // The Go queue was consumed when the successful response
                    // was produced. Retrying cannot recover a body that was
                    // interrupted after that point, so surface the loss and
                    // stop instead of silently continuing with missing frames.
                    failAll("stream poll response body failed");
                    break;
                }
                const frames = decodeFrames(buf);
                if (frames === null) {
                    // A framing mismatch means a stale cached runtime against a
                    // newer Go side. Retrying cannot fix that, and letting it
                    // fall into the backoff below would spin silently forever,
                    // so fail every connection with a reason instead.
                    closeAll(1002, "unrecognised stream framing");
                    break;
                }
                deliver(frames);
            }
            // Re-poll immediately, on data and on an expired hold alike.
        }
        catch (err) {
            if (abort.signal.aborted || G.connections.size === 0)
                break;
            backoff = backoff ? Math.min(backoff * 2, BACKOFF_MAX) : BACKOFF_MIN;
            try {
                await sleep(backoff, abort.signal);
            }
            catch (_b) {
                break;
            }
        }
    }
    if (G.pollAbort === abort)
        G.pollAbort = undefined;
    G.polling = false;
    // A connection opened while we were winding down: pick the loop back up.
    if (G.connections.size > 0) {
        startPolling();
    }
}
function isRetryablePollStatus(status) {
    return status === 408 || status === 425 || status === 429 || (status >= 500 && status <= 599);
}
// Validate the complete response before dispatching any part of it. A short
// platform response must not deliver a valid prefix and then throw RangeError:
// the Go queue has already been drained, so retrying cannot recover those
// frames. Treat the whole response as a protocol error instead.
function decodeFrames(buf) {
    if (buf.byteLength < 9)
        return null;
    const dv = new DataView(buf);
    if (dv.getUint8(0) !== 0x57 || dv.getUint8(1) !== 0x53 ||
        dv.getUint8(2) !== 0x31 || dv.getUint8(3) !== 0x00 ||
        (dv.getUint8(4) & -2) !== 0) {
        return null;
    }
    const count = dv.getUint32(5);
    const frames = [];
    let off = 9;
    for (let i = 0; i < count; i++) {
        if (off + 9 > buf.byteLength)
            return null;
        const connID = dv.getUint32(off);
        off += 4;
        const kind = dv.getUint8(off);
        off += 1;
        const len = dv.getUint32(off);
        off += 4;
        if (kind > KIND_ERROR || len > buf.byteLength - off)
            return null;
        const payload = buf.slice(off, off + len);
        off += len;
        frames.push({ connID, kind, payload });
    }
    return off === buf.byteLength ? frames : null;
}
function deliver(frames) {
    for (const frame of frames) {
        const connID = frame.connID;
        const kind = frame.kind;
        const payload = frame.payload;
        const conn = G.connections.get(connID);
        if (!conn)
            continue;
        switch (kind) {
            case KIND_DATA:
                conn._message(payload);
                break;
            case KIND_OPEN:
                conn._opened();
                break;
            case KIND_CLOSE:
                conn._closed(1000, "", true);
                break;
            case KIND_ERROR:
                conn._fail(new Error(new TextDecoder().decode(payload)));
                break;
        }
    }
}
function closeAll(code, reason) {
    for (const conn of [...G.connections.values()]) {
        conn._closed(code, reason, false);
    }
}
function failAll(reason) {
    for (const conn of [...G.connections.values()]) {
        conn._fail(new Error(reason));
    }
}

/*
 _	   __	  _ __
| |	 / /___ _(_) /____
| | /| / / __ `/ / / ___/
| |/ |/ / /_/ / / (__  )
|__/|__/\__,_/_/_/____/
The electron alternative for Go
(c) Lea Anthony 2019-present
*/
// Setup
if (hasDOM) {
    window._wails = window._wails || {};
}
// Notify backend
if (hasDOM) {
    window._wails.invoke = invoke;
    window._wails.clientId = clientId;
}
// Register platform handlers (internal API)
// Note: Window is the thisWindow instance (default export from window.ts)
// Binding ensures 'this' correctly refers to the current window instance
if (hasDOM) {
    window._wails.handlePlatformFileDrop = thisWindow.HandlePlatformFileDrop.bind(thisWindow);
}
// Linux-specific drag handlers (GTK intercepts DOM drag events)
if (hasDOM) {
    window._wails.handleDragEnter = handleDragEnter;
    window._wails.handleDragLeave = handleDragLeave;
    window._wails.handleDragOver = handleDragOver;
}
if (hasDOM) {
    invoke("wails:runtime:ready");
}
/**
 * Loads a script from the given URL if it exists.
 * Uses HEAD request to check existence, then injects a script tag.
 * Silently ignores if the script doesn't exist.
 */
function loadOptionalScript(url) {
    return fetch(url, { method: 'HEAD' })
        .then(response => {
        if (response.ok) {
            // Verify the response is actually JavaScript and not an HTML fallback
            // (e.g. Vite dev server returns index.html for unknown routes)
            const contentType = (response.headers.get('content-type') || '').toLowerCase();
            if (contentType.includes('javascript')) {
                const script = document.createElement('script');
                script.src = url;
                document.head.appendChild(script);
            }
        }
    })
        .catch(() => { }); // Silently ignore - script is optional
}
// Load custom.js if available (used by server mode for WebSocket events, etc.)
if (hasDOM) {
    loadOptionalScript('/wails/custom.js');
}

export { android as Android, application as Application, browser as Browser, calls as Call, CancelError, CancellablePromise, CancelledRejectionError, clipboard as Clipboard, create as Create, dialogs as Dialogs, events as Events, flags as Flags, ios as IOS, JSONStream, screens as Screens, Stream, system as System, updater as Updater, wml as WML, WailsSocket, thisWindow as Window, clientId, getTransport, loadOptionalScript, objectNames, setTransport };
