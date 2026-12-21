# People: `person`

`use @constructive-3d/people`. The catalogue, with a picture of every kind, pose and piece of clothing:
[docs/people](https://github.com/constructive-io/constructive-3d/blob/main/docs/people/README.md). The rules:
[specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#people).

A person stands on the ground about the origin and faces +z, with the left hand toward +x. Whatever the pose,
the lowest point is at y = 0. One person is about 1,500 triangles. It gives `geometry`.

A kind is a whole person: a build, clothes, a pose and colours. Anything about it can then be changed by name.

```constructive-3d
use @constructive-3d/people

add /geo/someone person
set kind jogger
set height 1.9
set hat cap
set glasses sunglasses
set color "#2f6fb0"
set pose wave
add geo
name someone
rotate 90 0 1 0
connect /geo/someone/geometry /obj/someone/geometry
```

`rotate 90 0 1 0` turns the person to face +x.

## Kinds

| Kind | What it is | `height` | `shoulders` | `depth` | `limbs` | `head` | `stride` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `commuter` | On the way to work in a hoodie and a beanie, a daypack on the back and a cup of coffee in hand. | 1.78 | 1.04 | 0.98 | 1 | 1 | 1.4 |
| `skater` | Slim, in a jacket with a cap on backwards, carrying a skateboard under one arm. | 1.75 | 0.92 | 0.88 | 0.9 | 1 | 1.4 |
| `professional` | Tall, walking in a long coat and sunglasses, a messenger bag across the body and a cup in hand. | 1.9 | 1.06 | 0.95 | 0.98 | 0.96 | 1.4 |
| `tourist` | Short, in a puffer jacket and a bucket hat, hair in a ponytail and a daypack, out for a look round. | 1.66 | 0.96 | 0.95 | 0.96 | 1.02 | 1.4 |
| `shopper` | Broad, standing in a denim jacket and a beanie with long hair, a tote bag in one hand. | 1.84 | 1.18 | 1.1 | 1.1 | 0.98 | 1.4 |
| `courier` | In a hoodie, a cap and sunglasses with a courier bag slung over one shoulder, looking up for a house number. | 1.78 | 1.04 | 0.98 | 1 | 1 | 1.4 |
| `jogger` | Slim, running in a short-sleeved shirt with hair tied back, in mid stride. | 1.75 | 0.92 | 0.88 | 0.9 | 1 | 2.4 |
| `child` | A child of about eight, small with a larger head, in a short-sleeved shirt and a cap with a daypack, waving. | 1.28 | 0.94 | 1 | 1.02 | 1.24 | 1.4 |

What each kind wears and how it stands:

| Kind | `pose` | `outerwear` | `hair` | `hat` | `bag` | `carries` | `glasses` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `commuter` | `stroll` | `hoodie` | `short` | `beanie` | `daypack` | `cup` | `none` |
| `skater` | `carry-board` | `jacket` | `short` | `cap-backwards` | `none` | `board` | `none` |
| `professional` | `walk` | `coat` | `bob` | `none` | `messenger` | `cup` | `sunglasses` |
| `tourist` | `swagger` | `puffer` | `ponytail` | `bucket` | `daypack` | `none` | `none` |
| `shopper` | `idle` | `jacket` | `long` | `beanie` | `none` | `tote` | `none` |
| `courier` | `look-up` | `hoodie` | `buzz` | `cap` | `courier` | `none` | `sunglasses` |
| `jogger` | `jog` | `tee` | `ponytail` | `none` | `none` | `none` | `none` |
| `child` | `wave` | `tee` | `short` | `cap` | `daypack` | `none` | `none` |

## Settings

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `commuter` | One of the eight kinds above. |
| `definition` | | A kind written in the scene: see [a kind of your own](#a-kind-of-your-own). |
| `height` | the kind's own | From the ground to the top of the head, standing straight. 0.8 to 2.6. |
| `shoulders` | the kind's own | How wide the shoulders, waist and hips are: 1 is as wide as most. 0.6 to 1.6. |
| `depth` | the kind's own | How deep the chest is, from front to back, likewise. 0.6 to 1.6. |
| `limbs` | the kind's own | How thick the arms and legs are, likewise. 0.6 to 1.6. |
| `head` | the kind's own | How large the head is for the body, likewise. 0.6 to 1.6. |
| `pose` | the kind's own | How the person stands, walks or sits: `idle`, `sit-ground`, `jog`, `walk`, `swagger`, `wave`, `stroll`, `carry-board`, `ride-board`, `sit`, `look-up`. |
| `outerwear` | the kind's own | What is worn on top: `hoodie`, `jacket`, `puffer` (quilted), `coat` (falls to the knee), `tee` (short sleeves and bare arms). |
| `hair` | the kind's own | `short`, `long`, `ponytail`, `afro`, `buzz`, `bob`. Under a hat it is tucked in. |
| `hat` | the kind's own | `none`, `beanie`, `cap`, `cap-backwards`, `bucket`, `helmet`. |
| `bag` | the kind's own | On the back or across the body: `none`, `daypack`, `courier`, `messenger`. |
| `carries` | the kind's own | In the hands, or under the feet: `none`, `cup`, `tote`, `board`, `riding`. |
| `glasses` | the kind's own | `none`, `sunglasses`. With `sunglasses` the eyes are covered. |
| `turns` | none | Turns of your own at any joint, laid over the pose: see [a pose of your own](#a-pose-of-your-own). |
| `path` | none | A list of at least two `[x, z]` points to walk along, there and back. |
| `travel` | 0 | How far the person has walked. Also an input, so an expression drives it. |
| `stride` | 1.4, `jogger` 2.4 | How far it goes in two steps, a left and a right. |
| `wander` | 0 | With no `path`, how far from where it stands it wanders. |
| `seed` | 0 | Which places it wanders to. |

`carries board` is a skateboard under the arm, made for the pose `carry-board`. `carries riding` is one under
the feet, made for `ride-board`; its wheels are then at y = 0.

```constructive-3d
use @constructive-3d/people

add /geo/skater person
set kind skater
set pose ride-board
set carries riding
add geo
name skater
connect /geo/skater/geometry /obj/skater/geometry
```

## Colours

Each is a setting, as `"#rrggbb"`. `color` is the outerwear. As a `commuter` comes: `skinColor` #d49d79,
`hairColor` #221b18, `hatColor` #9e3e2c, `color` #3c4854, `shirtColor` #d6cfc0, `pantsColor` #28303b,
`shoeColor` #cfc8ba, `soleColor` #1f2126, `accentColor` #c9933c, `bagColor` #4b5944, `carriedColor` #e3dcd0,
`carriedAccentColor` #825838, `metalColor` #7f878f, `eyeColor` #1c1d22, `gripColor` #202227.

Every other kind has colours of its own for most of these. They are listed under
[the kinds](https://github.com/constructive-io/constructive-3d/blob/main/docs/people/README.md#c3dperson) in
the catalogue.

## A pose of your own

A pose is a turn at each of thirteen joints: `pelvis`, `torso`, `head`, `shoulderL`, `elbowL`, `shoulderR`,
`elbowR`, `hipL`, `kneeL`, `ankleL`, `hipR`, `kneeR`, `ankleR`. `turns` lays turns of your own over the pose,
each about x, y and z in degrees. Less than 0 about x swings a limb that hangs down forward. About y turns it
to the person's left.

```constructive-3d
use @constructive-3d/people

add /geo/someone person
set kind shopper
set turns {"head": [0, 40, 0], "shoulderR": [-150, 0, -20], "elbowR": [-30, 0, 0]}
add geo
name someone
connect /geo/someone/geometry /obj/someone/geometry
```

## Walking

`travel` is how far a person has walked. It turns the legs and arms through their stride, one stride every
`stride` metres, and sets the lower foot on the ground, so the body rises and falls as it goes. The poses that
walk are `walk`, `stroll`, `swagger`, `jog` and `carry-board`. In any other pose a person is moved and does
not step.

With a `path`, `travel` also takes the person along it, facing the way it goes, and back again from the end.
`$T` is the scene's time in seconds, so this is a walk at 1.3 metres a second.

```constructive-3d
use @constructive-3d/people

add /geo/walker person
set kind professional
set pose walk
set path [[-6, 0], [6, 0], [6, 4]]
expr /geo/walker/travel "$T * 1.3"
add geo
name walker
connect /geo/walker/geometry /obj/walker/geometry
```

With no path, `wander` makes one: from where the person stands to five places within that distance and back,
chosen by `seed`.

```constructive-3d
use @constructive-3d/people

add /geo/idler person
set kind tourist
set pose stroll
set wander 4
set seed 2
expr /geo/idler/travel "$T * 0.9"
add geo
name idler
connect /geo/idler/geometry /obj/idler/geometry
```

- A path is measured from the node's own origin, so moving the object moves the whole path with it.
- With `travel` 0 and no path, a person is exactly its pose.
- A person who walks is made again at each frame. Keep that to the people a scene is about: tens, not
  thousands. People who stand still cost nothing each frame.

## A kind of your own

A `definition` is a kind written in the scene. It is laid over the kind it is `from` and says only what
differs, as `numbers`, `choices`, `colors` and `words`. A setting of the node is laid over it in turn.

```constructive-3d
use @constructive-3d/people

add /geo/mine person
set definition {"from": "jogger", "numbers": {"height": 1.9}, "choices": {"hat": "cap", "glasses": "sunglasses"}, "colors": {"color": "#2f6fb0"}}
add geo
name mine
connect /geo/mine/geometry /obj/mine/geometry
```

A program that reads scenes can give such definitions names, and they are then kinds like the ones above:
`people(contexts, { kinds })`.
[Digital assets](https://github.com/constructive-io/constructive-3d/blob/main/docs/assets.md#4-kinds-of-your-own-by-name)
says how.

## What goes wrong

A number out of its range, a colour that is not a colour, a kind or a choice there is none of, or a joint
there is none of, is an `invalid-person` error that names the node and the setting.
