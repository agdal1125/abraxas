import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { loadErrandProps, type MakeProp } from "./errand-prop";
import type { ResidentView } from "../core/residents";
import { lumiDisplay } from "./lumi-craft";

type Npc = "lumi" | "echo" | "or";
type Placement = { id: string; asset: string; x: number; z: number; rot?: number; scale?: number };
type View = ResidentView<"lumi"> | ResidentView<"echo"> | ResidentView<"or">;
const extraKeys: Record<Npc, string[]> = {
  lumi: ["prop-lumi-horn", "prop-lumi-notice", "prop-lumi-material", "prop-lumi-field", "prop-lumi-score", "prop-moka-dropoff", ...["circle", "triangle", "square"].map(s => `prop-lumi-decoration-${s}`)],
  echo: ["prop-echo-book"],
  or: ["prop-or-bucket-empty", "prop-or-bucket-sand", "prop-or-bell", ...["circle", "triangle", "square"].map(s => `prop-or-gear-${s}`)]
};
const slots: Record<Npc, string[]> = {
  lumi: ["circle-1", "circle-2", "triangle-1", "triangle-2", "square-1", "square-2"],
  echo: ["plant-1", "plant-2", "cooking-1", "cooking-2", "stars-1", "stars-2"],
  or: ["axle-circle", "axle-triangle", "axle-square"]
};
const boards: Record<Npc, string> = { lumi: "lumi-decoration-board", echo: "echo-bookshelf", or: "or-clock-board" };

export class ResidentProps {
  private group = new THREE.Group();
  private pieces = new Map<string, THREE.Object3D>();
  private carried = new Map<string, THREE.Object3D>();
  private link?: THREE.Mesh;
  readonly objects = new Map<string, THREE.Object3D>();

  private constructor(private npc: Npc, scene: THREE.Scene, private player: THREE.Object3D, placements: Placement[], make: MakeProp) {
    scene.add(this.group);
    for (const p of placements) {
      const object = lumiDisplay(p.id, make) ?? make(p.asset);
      object.position.set(p.x, 0, p.z); object.rotation.y = p.rot ?? 0; object.scale.setScalar(p.scale ?? 1);
      // Keep the return plinth below the puppy's paws at the festival.
      if (p.id === "lumi-notice-return") object.scale.y *= .46;
      this.group.add(object); this.objects.set(p.id, object);
    }
    const carriedKeys = npc === "lumi" ? extraKeys.lumi.slice(0, 5) : npc === "or" ? extraKeys.or.slice(0, 3) : [];
    for (const key of carriedKeys) {
      const object = make(key);
      object.visible = false; this.carried.set(key, object);
    }
    if (npc === "lumi") {
      const mailbox = new THREE.Mesh(new THREE.BoxGeometry(.3, .23, .2), new THREE.MeshStandardMaterial({ color: "#9E8FC7" }));
      mailbox.position.y = .625; this.objects.get("lumi-mailbox")?.add(mailbox);
    }
    if (npc === "echo") {
      for (const id of ["book", "record", "notebook", "legend"]) {
        const object = make("prop-echo-book"); object.visible = false; this.carried.set(`echo:${id}`, object);
      }
      const door = this.objects.get("echo-attic-door");
      door?.traverse(child => { if (child instanceof THREE.Mesh) child.visible = false; });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(.48, .8, .06), new THREE.MeshStandardMaterial({ color: "#5B567D" }));
      panel.position.y = .4; panel.castShadow = true; door?.add(panel);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(.42, .3, .32), new THREE.MeshStandardMaterial({ color: "#BDEBF5", transparent: true, opacity: .26, depthWrite: false }));
      glass.position.y = .65; this.objects.get("echo-glass-case")?.add(glass);
    }
    const board = this.objects.get(boards[npc]);
    if (!board) throw new Error(`Missing resident board: ${boards[npc]}`);
    slots[npc].forEach((slot, i) => {
      const shape = npc === "lumi" ? slot.split("-")[0] : slot.slice(5);
      const key = npc === "lumi" ? `prop-lumi-decoration-${shape}` : npc === "echo" ? "prop-echo-book" : `prop-or-gear-${shape}`;
      const piece = make(key); piece.name = `piece:${slot}`; piece.visible = false;
      if (npc === "or") { piece.scale.setScalar(.55); piece.position.set((i - 1) * .2, .085, 0); }
      else { piece.scale.setScalar(npc === "echo" ? .5 : .85); piece.position.set((i % 3 - 1) * .2, .095, i < 3 ? -.1 : .1); }
      board.add(piece); this.pieces.set(slot, piece);
    });
    if (npc === "or") {
      const wire = new THREE.CatmullRomCurve3([
        [.174, .235], [.188, .206], [.225, .205], [.239, .233], [.212, .258],
        [.066, .27], [.023, .305], [.046, .355], [.094, .356], [.116, .325]
      ].map(([x, z]) => new THREE.Vector3(x, .017, z)));
      const hook = new THREE.Mesh(new THREE.TubeGeometry(wire, 32, .015, 8), new THREE.MeshStandardMaterial({ color: "#EEA24A", roughness: .37, metalness: .3 }));
      hook.castShadow = true; hook.name = "lantern-hook";
      this.objects.get("or-review-together")!.add(hook);
      this.objects.get("or-review-alone")!.add(hook.clone());
      const diagram = this.objects.get("or-lantern-link");
      if (!diagram) throw new Error("Missing lantern diagram");
      // The missing edge runs from the teal trace to the lamp. Single-pixel lines disappear on the pale slate.
      diagram.scale.setScalar(1.7); diagram.position.y = .02;
      this.link = new THREE.Mesh(new THREE.BoxGeometry(.25, .017, .052), new THREE.MeshBasicMaterial({ color: "#473456" }));
      this.link.position.set(-.005, .084, .086); this.link.name = "lantern-link"; this.link.visible = false;
      const gold = new THREE.Mesh(new THREE.BoxGeometry(.236, .018, .029), new THREE.MeshBasicMaterial({ color: "#FFCA45" }));
      gold.position.y = .007; this.link.add(gold); diagram.add(this.link);
    }
    this.group.visible = false;
  }

  static async load(npc: Npc, scene: THREE.Scene, player: THREE.Object3D, placements: Placement[], load: (key: string) => Promise<GLTF>): Promise<ResidentProps> {
    const residentPlacements = placements.filter(p => p.id.startsWith(`${npc}-`));
    const keys = new Set([...residentPlacements.map(p => p.asset), ...extraKeys[npc]]);
    return new ResidentProps(npc, scene, player, residentPlacements, await loadErrandProps(keys, load));
  }

  setView(view: View | null): void {
    this.group.visible = !!view && view.phase !== "locked";
    for (const object of this.carried.values()) { object.visible = false; object.removeFromParent(); }
    if (!view || !this.group.visible) return;
    for (const [id, object] of this.objects) object.visible = view.activeTargetIds.includes(id);
    const board = this.objects.get(boards[this.npc])!;
    board.visible = board.visible || Object.keys(view.placements).length > 0;
    for (const [slot, object] of this.pieces) object.visible = Object.hasOwn(view.placements, slot);
    if (this.npc === "lumi") this.setLumi(view as ResidentView<"lumi">);
    else if (this.npc === "echo") this.setEcho(view as ResidentView<"echo">);
    else this.setOr(view as ResidentView<"or">);
  }

  private hold(object: THREE.Object3D, key: string): void {
    this.player.add(object);
    object.scale.setScalar(.76);
    object.position.set(0, .196, .267);
    if (key === "prop-lumi-horn") {
      object.position.set(.024, .188, .291);
      object.scale.setScalar(1.03);
      object.rotation.set(-.14, .28, -.315);
    } else if (key === "prop-or-bell") {
      object.position.set(0, .232, .242);
      object.scale.setScalar(.69);
    } else if (key.startsWith("prop-or-bucket-")) {
      object.position.set(0, .185, .267);
      object.scale.setScalar(.656);
    } else if (key === "prop-lumi-notice" || key === "prop-lumi-score") {
      object.position.set(0, .255, .253);
      object.rotation.set(key === "prop-lumi-score" ? .81 : .59, 0, 0);
      object.scale.setScalar(.82);
    } else if (this.npc === "echo") {
      object.position.set(0, .255, .236);
      object.rotation.set(.69, -.32, 0);
    }
    object.visible = true;
  }

  private move(key: string, location: string, destination: string): void {
    const object = this.carried.get(key)!;
    if (location === "player") this.hold(object, key);
    else if (location === `${this.npc}-rest` || location === "delivered") {
      const target = this.objects.get(location === "delivered" ? destination : `${this.npc}-rest`);
      if (target) {
        target.add(object); object.rotation.set(0, 0, 0); object.position.set(0, .51, 0);
        object.scale.set(.8, .8 * target.scale.x / target.scale.y, .8);
        object.visible = true; target.visible = true;
      }
    }
  }

  private setLumi(view: ResidentView<"lumi">): void {
    const notice = view.choices[2] === "a" ? "prop-lumi-horn" : "prop-lumi-notice";
    const material = view.choices[3] === "b" ? "prop-lumi-field" : "prop-lumi-material";
    for (const [id, sources] of Object.entries({ notice: ["lumi-horn", "lumi-notices"], material: ["lumi-ribbon-source", "lumi-field-source"], score: ["lumi-score-new", "lumi-score-old"] })) {
      if (view.objects[id as keyof typeof view.objects] !== "source") for (const source of sources) this.objects.get(source)!.visible = false;
    }
    for (const [id, object] of Object.entries(view.objects)) {
      const key = id === "notice" ? notice : id === "material" ? material : "prop-lumi-score";
      const destination = id === "notice" ? "lumi-notice-return" : id === "material" ? "lumi-stage-workbench" : "lumi-musician-stand";
      this.move(key, object, destination);
    }
  }

  private setEcho(view: ResidentView<"echo">): void {
    const destinations: Record<string, string> = { book: "echo-story", record: "echo-reading-desk", notebook: view.choices[2] === "a" ? "echo-cooking-shelf" : "echo-story-table", legend: view.choices[5] === "a" ? "echo-glass-case" : "echo-open-display" };
    slots.echo.forEach((slot, i) => {
      const piece = this.pieces.get(slot)!;
      piece.position.set(view.choices[3] === "a" ? (Math.floor(i / 2) - 1) * .2 : (i % 3 - 1) * .2, .095, view.choices[3] === "a" ? (i % 2 ? .1 : -.1) : (i < 3 ? -.1 : .1));
    });
    for (const [id, sources] of Object.entries({ book: ["echo-picture-book"], record: ["echo-history-record", "echo-attic-record"], notebook: ["echo-notebook"], legend: ["echo-legend"] })) {
      if (view.objects[id as keyof typeof view.objects] !== "source") for (const source of sources) this.objects.get(source)!.visible = false;
    }
    // Each delivered book uses its own clone so several destinations remain visible.
    for (const [id, location] of Object.entries(view.objects)) this.moveEcho(id, location, destinations[id]!);
  }

  private moveEcho(id: string, location: string, destination: string): void {
    const key = `echo:${id}`; const object = this.carried.get(key)!;
    object.visible = false; object.removeFromParent();
    if (location === "player") this.hold(object, key);
    else if (location === "echo-rest" || location === "delivered") {
      const target = this.objects.get(location === "delivered" ? destination : "echo-rest");
      if (target) { target.add(object); object.rotation.set(0, 0, 0); object.position.set(0, location === "delivered" && destination === "echo-cooking-shelf" ? .3 : location === "delivered" && destination === "echo-story" ? .45 : .51, 0); object.scale.setScalar(.8); object.visible = true; target.visible = true; }
    }
  }

  private setOr(view: ResidentView<"or">): void {
    // Let both walkers go around the board on their way back from the sand.
    if (view.phase === "sand_delivery") this.objects.get(boards.or)!.visible = true;
    const filled = !["find_sand", "sand"].includes(view.phase);
    if (view.objects.bucket !== "source") this.objects.get("or-bucket")!.visible = false;
    const bell = this.objects.get("or-bell")!;
    if (view.objects.bell !== "source") bell.visible = false;
    else if (view.phase === "completed" || view.phase === "report") bell.visible = view.choices[5] === "a";
    this.move(filled ? "prop-or-bucket-sand" : "prop-or-bucket-empty", view.objects.bucket, "or-grinding-bench");
    this.move("prop-or-bell", view.objects.bell, "or-plaza-stand");
    if (this.link) this.link.visible = ["choose_05", "hook", "choose_06", "finish", "bell_delivery", "report", "completed"].includes(view.phase);
    const diagram = this.objects.get("or-lantern-link")!; diagram.visible ||= !!this.link?.visible;
  }
}
