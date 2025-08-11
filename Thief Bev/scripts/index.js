import { world, system } from "@minecraft/server";

const sneakingTime = {};
const thiefTarget = new Map();
const stealDuration = {};

const rayCastFilter = {
  ignoreBlockCollision: false,
  includeLiquidBlocks: false,
  includePassableBlocks: false,
  maxDistance: 2,
};

system.run(() => {
  system.runInterval(main);
});

async function main() {
  world.getPlayers().forEach((player) => {
    if (player.hasTag("resetStealableCooldown")) {
      player.setDynamicProperty("cooldown", 0);
      player.removeTag("resetStealableCooldown");
    }

    const playerManage = new playerManager(player);
    if (thiefTarget.has(player)) {
      playerManage.main();
    }

    playerManage.sneakEvent();
  });
}

const isDay = () => world.getDay() < 13000;

class playerManager {
  constructor(player) {
    this.player = player;
  }

  main() {
    this.timingEvent();
    this.actionbar();
    this.minigame();
    this.success();
  }

  sneakEvent() {
    let duration = sneakingTime[this.player.id];
    if (this.player.isSneaking) {
      if (typeof duration !== "number") duration = 0;
      duration += 1;

      if (duration > 20) {
        const target = this.getPlayerAtLookingDirection(this.player);

        if (!target) return;

        thiefTarget.set(this.player, target.name);
      }
    } else duration = 0;

    sneakingTime[this.player.id] = duration;
  }

  getInventory() {
    const inventory = this.player.getComponent(
      "minecraft:inventory"
    )?.container;

    if (!inventory) return;
    const items = [];

    for (let slot = 0; slot < inventory.size; slot++) {
      if (slot > 4 && slot < 9) continue;
      const item = inventory.getItem(slot);
      if (!item) continue;

      items.push({ slot, item });
    }

    return { inventory, items };
  }

  getPlayerAtLookingDirection() {
    let rayCastEntities =
      this.player.getEntitiesFromViewDirection(rayCastFilter);

    rayCastEntities = rayCastEntities.filter(
      ({ entity }) => entity.typeId === "minecraft:player"
    );

    rayCastEntities = rayCastEntities.sort((a, b) => a.distance - b.distance);

    if (rayCastEntities.length < 1) return;

    const target = rayCastEntities[0].entity;
    const cooldown = target.getDynamicProperty("cooldown") || 0;
    if (system.currentTick - cooldown < 18000) return;

    return target;
  }

  timingEvent() {
    let duration = stealDuration[this.player.id];
    if (typeof duration !== "number") duration = 0;

    duration += 1;
    const durationSeconds = duration / 20;
    if (durationSeconds % 3 === 0) this.player.playSound("random.orb");

    if (durationSeconds % 10 === 0) {
      const value = Math.round(Math.random() * 2);
      this.player.setDynamicProperty("timingEvent", value);
      this.player.setDynamicProperty("timingEventTick", system.currentTick);
    }

    if (typeof this.player.getDynamicProperty("timingEvent") === "undefined")
      this.player.setDynamicProperty("text", "");
    stealDuration[this.player.id] = duration;
  }

  minigame() {
    const timingEvent = this.player.getDynamicProperty("timingEvent");
    const timingTick = this.player.getDynamicProperty("timingEventTick");

    if (
      typeof timingEvent === "undefined" &&
      typeof this.getPlayerAtLookingDirection() === "undefined"
    ) {
      this.cancelEvent();
      this.player.playSound("random.click");
      
      this.player.setDynamicProperty("text", "FAIL");
    }

    if (typeof timingEvent === "undefined") return;

    const actions = [
      {
        event: this.player.isSneaking,
        name: "SIT",
      },
      {
        event: this.player.isJumping,
        name: "JUMP",
      },
      {
        event: !this.player.isSneaking && !this.player.isJumping,
        name: "STAND",
      },
    ];

    this.player.setDynamicProperty("text", actions[timingEvent].name);

    if (system.currentTick - timingTick > 30) {
      this.cancelEvent();
      this.player.playSound("random.click");
      this.player.setDynamicProperty("text", "FAIL");
      this.player.setDynamicProperty("timingEvent", undefined);
    } else if (actions[timingEvent].event)
      this.player.setDynamicProperty("timingEvent", undefined);
  }

  cancelEvent() {
    thiefTarget.delete(this.player);
    stealDuration[this.player.id] = 0;
    sneakingTime[this.player.id] = 0;
  }

  success() {
    if (stealDuration[this.player.id] / 20 < 30) return;

    const name = thiefTarget.get(this.player);
    const target = world.getPlayers({ name })[0];

    const targetManager = new playerManager(target);
    const targetInv = targetManager.getInventory();
    const playerInv = this.getInventory().inventory;

    if (targetInv.items.length > 0) {
      const itemAmount = Math.round(Math.random());
      for (let i = 0; i < itemAmount + 1; i++) {
        const itemIndex = Math.round(
          Math.random() * (targetInv.items.length - 1)
        );
        const ITEM = targetInv.items[itemIndex];

        targetInv.inventory.setItem(ITEM.slot, null);
        playerInv.addItem(ITEM.item);
      }
    }

    this.cancelEvent();
    target.setDynamicProperty("cooldown", system.currentTick);
    this.player.playSound("random.levelup");
    this.player.setDynamicProperty("text", "SUCCESS");
  }

  actionbar() {
    let duration = stealDuration[this.player.id];
    if (typeof duration !== "number") duration = 0;
    const durationSeconds = duration / 20;
    const timeLeft = Math.round(30 - durationSeconds);
    const text = this.player.getDynamicProperty("text") || "";

    this.player.onScreenDisplay.setActionBar(`THIEF::${timeLeft}${text}`);
  }
}
