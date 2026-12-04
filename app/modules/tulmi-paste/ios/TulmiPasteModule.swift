import ExpoModulesCore
import ObjectiveC
import UIKit
import UniformTypeIdentifiers

/// A CHAT BOX'S OWN PASTE TAKES A PICTURE (TAILZU-BACKEND docs/copy-paste.md "The phone").
///
/// React Native's text box offers Paste only for words: with a picture on the clipboard, a long press showed no Paste at
/// all. Here the box that has the keyboard and takes pictures (JavaScript arms it on focus: src/sdui/components/pasteKey.tsx)
/// offers the system's own Paste for a picture too, and when it is chosen the pictures go to JavaScript as files
/// ("onPasted": { files: [{ uri, name, mime, size }] }), which puts them on the message as a picked photo goes.
///
/// HOW. React Native's two text boxes (RCTUITextField, one line; RCTUITextView, several) decide what their menu offers in
/// canPerformAction(_:withSender:) and paste in paste(_:). Both are given a step in front: for the ARMED box only, with a
/// picture on the clipboard, Paste is offered, and a Paste with no words on the clipboard takes the pictures; everything
/// else goes on to React Native exactly as before. A class that is not there (a React Native that renamed it) is left alone.
///
/// NO PROMPT, NOTHING READ UNASKED. Whether the clipboard holds a picture (hasImages, hasStrings) is asked without the
/// system's "Allow Paste" prompt and without reading it. The clipboard is read only inside a Paste the person chose from the
/// menu (or ⌘V), which iOS allows without asking.
public class TulmiPasteModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TulmiPaste")
    Events("onPasted")

    OnCreate {
      PasteHook.shared.module = self
      DispatchQueue.main.async { PasteHook.install() }
    }

    /// true: the box that has the keyboard now takes a pasted picture. false: it let go (kept if it still has the keyboard,
    /// as when the next box's focus is told first).
    Function("armPaste") { (on: Bool) in
      DispatchQueue.main.async { PasteHook.shared.arm(on) }
    }
  }
}

final class PasteHook: NSObject {
  static let shared = PasteHook()
  /// The most pictures one Paste puts on a message (the ask door takes 8).
  static let most = 8
  weak var module: TulmiPasteModule?
  /// The box that takes a picture, while it has the keyboard.
  private weak var box: UIResponder?
  private static var installed = false
  fileprivate static var found: UIResponder?

  func arm(_ on: Bool) {
    if on {
      box = PasteHook.firstResponder()
    } else if let b = box, !b.isFirstResponder {
      box = nil
    }
  }

  /// Whether this box, now, offers and takes a picture: it is the armed one, it has the keyboard, a picture is there.
  func takes(_ obj: AnyObject) -> Bool {
    guard let b = box, b === obj, b.isFirstResponder else { return false }
    // A box whose menu JavaScript hid (contextMenuHidden) offers nothing, as React Native's own check says.
    let hidden = NSSelectorFromString("contextMenuHidden")
    if b.responds(to: hidden), (b.value(forKey: "contextMenuHidden") as? Bool) == true { return false }
    return UIPasteboard.general.hasImages
  }

  /// Whatever has the keyboard: the action goes to the first responder, which says who it is.
  private static func firstResponder() -> UIResponder? {
    found = nil
    _ = UIApplication.shared.sendAction(#selector(UIResponder.tz_pasteFound(_:)), to: nil, from: nil, for: nil)
    let r = found
    found = nil
    return r
  }

  static func install() {
    guard !installed else { return }
    installed = true
    for name in ["RCTUITextField", "RCTUITextView"] {
      if let cls = NSClassFromString(name) { hook(cls) }
    }
  }

  private static func hook(_ cls: AnyClass) {
    let canSel = #selector(UIResponder.canPerformAction(_:withSender:))
    let pasteSel = #selector(UIResponderStandardEditActions.paste(_:))

    if let m = class_getInstanceMethod(cls, canSel) {
      typealias Can = @convention(c) (AnyObject, Selector, Selector, AnyObject?) -> Bool
      let was = unsafeBitCast(method_getImplementation(m), to: Can.self)
      let now: @convention(block) (AnyObject, Selector, AnyObject?) -> Bool = { me, action, sender in
        if action == pasteSel, PasteHook.shared.takes(me) { return true }
        return was(me, canSel, action, sender)
      }
      put(cls, canSel, m, imp_implementationWithBlock(unsafeBitCast(now, to: AnyObject.self)))
    }

    if let m = class_getInstanceMethod(cls, pasteSel) {
      typealias Paste = @convention(c) (AnyObject, Selector, AnyObject?) -> Void
      let was = unsafeBitCast(method_getImplementation(m), to: Paste.self)
      let now: @convention(block) (AnyObject, AnyObject?) -> Void = { me, sender in
        // Words on the clipboard stay words (a note with a picture in it pastes its words, as before).
        if PasteHook.shared.takes(me), !UIPasteboard.general.hasStrings, PasteHook.shared.deliver() { return }
        was(me, pasteSel, sender)
      }
      put(cls, pasteSel, m, imp_implementationWithBlock(unsafeBitCast(now, to: AnyObject.self)))
    }
  }

  /// The class's own method replaced; one it only inherits is given to it, so its parent (every UITextField) is untouched.
  private static func put(_ cls: AnyClass, _ sel: Selector, _ m: Method, _ imp: IMP) {
    if !class_addMethod(cls, sel, imp, method_getTypeEncoding(m)) { method_setImplementation(m, imp) }
  }

  /// The pictures on the clipboard, read now (inside the Paste), written to the caches and handed to JavaScript. false when
  /// none could be read, so the box's own Paste runs instead.
  func deliver() -> Bool {
    let pb = UIPasteboard.general
    // A GIF stays a GIF and a PNG keeps its clear parts; anything else that is a picture goes as a JPEG.
    let kept: [(String, String, String)] = [
      (UTType.gif.identifier, "gif", "image/gif"),
      (UTType.png.identifier, "png", "image/png"),
      (UTType.jpeg.identifier, "jpg", "image/jpeg"),
    ]
    var taken: [(Data, String, String)] = []
    for i in 0..<min(pb.numberOfItems, PasteHook.most) {
      let item = IndexSet(integer: i)
      var got: (Data, String, String)?
      for (type, ext, mime) in kept {
        if let d = pb.data(forPasteboardType: type, inItemSet: item)?.first, !d.isEmpty { got = (d, ext, mime); break }
      }
      if got == nil, let types = pb.types(forItemSet: item)?.first {
        for id in types {
          guard let t = UTType(id), t.conforms(to: .image),
                let d = pb.data(forPasteboardType: id, inItemSet: item)?.first,
                let jpeg = UIImage(data: d)?.jpegData(compressionQuality: 0.9) else { continue }
          got = (jpeg, "jpg", "image/jpeg")
          break
        }
      }
      if let g = got { taken.append(g) }
    }
    if taken.isEmpty, let images = pb.images {
      for img in images.prefix(PasteHook.most) {
        if let jpeg = img.jpegData(compressionQuality: 0.9) { taken.append((jpeg, "jpg", "image/jpeg")) }
      }
    }
    if taken.isEmpty { return false }

    let pictures = taken
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      let fm = FileManager.default
      let dir = fm.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("tz-paste", isDirectory: true)
        .appendingPathComponent(UUID().uuidString, isDirectory: true)
      try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
      var files: [[String: Any]] = []
      for (n, (data, ext, mime)) in pictures.enumerated() {
        let name = pictures.count > 1 ? "Pasted picture \(n + 1).\(ext)" : "Pasted picture.\(ext)"
        let url = dir.appendingPathComponent(name)
        if (try? data.write(to: url)) != nil {
          files.append(["uri": url.absoluteString, "name": name, "mime": mime, "size": data.count])
        }
      }
      if files.isEmpty { return }
      DispatchQueue.main.async { self?.module?.sendEvent("onPasted", ["files": files]) }
    }
    return true
  }
}

extension UIResponder {
  /// Sent to nobody in particular, so it reaches whatever has the keyboard (PasteHook.firstResponder).
  @objc func tz_pasteFound(_ sender: Any?) {
    PasteHook.found = self
  }
}
