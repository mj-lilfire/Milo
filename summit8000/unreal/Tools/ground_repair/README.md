Repaired gaps in the 8 m ground (test levels only, 1 January 2027)

<peak>.npz: "cell" = index in the 4033 x 4033 height grid (row 0 north, column 0 west, row * 4033 + column), "change_dm" = height to ADD to Generated/<peak>_4033.f32, in tenths of a metre. Only changes over 1 m are listed. All listed cells are ground FILLED from 30 m data; measured cells never change. Made by Tools/gap_fill.py.
All files but nanga-parbat.npz hold only cells within 4.9 km of the centre, the part the test levels use. k2.npz also contains the filled lump put right earlier by knob_fix.py.
lhotse.npz is Everest's change put onto Lhotse's own grid (centre lat0, lon0 of lhotse_unreal.json), because Lhotse's film stands in Everest's scene; its 4.9 km are counted from EVEREST's centre.
In the test levels the change fades out between about 4.6 and 4.9 km from the centre (fine_patch.py), so beyond that the old ground stands.

route_points_moved.json: for every route, the samples (every 5 m, straight between the points in data/routes) whose ground moved by more than 10 m: metres east and south of the centre, old and new height. The dashed film lines follow ridges between the points and must be checked against the ground itself.

Updated 1 January 2027, evening, for the mountains whose repair was corrected (filled ground kept within its two sources): K2, Kangchenjunga, Gasherbrum I, Gasherbrum II, Broad Peak, Annapurna. route_points_moved.json was not remade for them.

Heights: NASA HMA 8 m DEM (Shean 2017), Copernicus DEM (c) DLR/Airbus.
