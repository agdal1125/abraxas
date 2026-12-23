import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import type { MokaView } from "../core/moka-errand";
import { MokaProps } from "./moka-props";

describe("moka props", () => {
  it("restores the basket, display and placed bread from the confirmed view", async () => {
    const scene = new THREE.Scene(), player = new THREE.Group();
    const placements = [
      { id: "moka-basket-source", asset: "prop-moka-basket", x: 1, z: 1 },
      { id: "moka-display", asset: "prop-moka-display", x: 2, z: 2 },
      { id: "moka-rest", asset: "prop-moka-dropoff", x: 3, z: 3 },
      { id: "moka-workshop-dropoff", asset: "prop-moka-dropoff", x: 4, z: 4 },
    ];
    const props = await MokaProps.load(scene, player, placements, async () => ({ scene: new THREE.Group() }) as GLTF);
    const view: MokaView = { phase: "deliver", basket: "player", placements: { "walnut-left": "walnut-1" }, objectiveKey: "", activeTargetIds: [], resumePointId: null, route: "gentle", display: "high", branched: true };
    const source = props.objects.get("moka-basket-source")!, display = props.objects.get("moka-display")!;
    props.setView(view);
    const basket = player.children[0]!;
    expect(source.parent).toBe(scene.children[0]);
    expect(source.position.toArray()).toEqual([1, 0, 1]);
    expect(basket.position.toArray()).toEqual([0, .181, .239]);
    expect(basket.scale.x).toBe(.56);
    expect(basket.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0);
    const tiers = display.children.at(-1)!;
    expect(tiers.children).toHaveLength(3);
    expect(tiers.children[1]!.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([2, .58, 2]);
    props.setView({ ...view, basket: "moka-rest", display: "low" });
    expect(basket.parent).toBe(props.objects.get("moka-rest"));
    expect(basket.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([3, .51, 3]);
    expect(basket.scale.x).toBe(1);
    expect(tiers.children).toHaveLength(1);
    props.setView({ ...view, basket: "delivered" });
    expect(basket.parent).toBe(props.objects.get("moka-workshop-dropoff"));
    expect(basket.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([4, .51, 4]);
    props.setView({ ...view, basket: "source" });
    expect(basket.parent).toBe(source);
    expect(basket.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([1, .51, 1]);
    props.setView(null);
    expect(basket.parent).toBeNull();
    expect(scene.children[0]!.visible).toBe(false);
  });
});
