# Viral injection planner

Developed by **Dr. Guang-Wei Zhang**, Zhang Laboratory, Virginia Commonwealth University.

Open index.html in a current browser. The planner includes the atlas, reference coordinates and all 2,992 green tracer-channel snapshots. The website loads the selected snapshot automatically. On HTTPS the app caches its interface, atlas and viewed sections for return visits. For offline access to the entire image collection, extract the complete ZIP once and open index.html.

## Planning

Choose a target on the coronal section or find a labelled structure by name. With **Target** fixed, changing the coronal tilt recalculates the dorsal surface entry and needle depth. With **Entry & depth** fixed, changing tilt moves the target. Drag the surface marker to move entry ML while retaining the angle and needle depth. Use the AP plane control to reposition the entire trajectory. The AP tilt is always 0°. ML tilt is selectable from −15° to +15° in 5° steps. Positive points the tip outward on the selected hemisphere. Negative points the tip toward the midline. Switching hemisphere mirrors the plan. At the midline the selected hemisphere defines the sign. Existing plans retain their absolute tilt and infer the hemisphere from their fixed point when needed.

The entry AP and ML refer to the dorsal brain envelope, used as an approximation of the craniotomy location. Depth along the needle starts at that surface. Target DV is relative to bregma. The planner shows both lab coordinate conventions for each endpoint, plus the original Allen atlas coordinates. All displayed triplets use AP / ML / DV order.

| Readout | Origin and units | Definition |
| --- | --- | --- |
| Qiu 2018 in vivo | Bregma, mm | Lab Neuropixels Planner’s 5° pitch and AP ×1.031, ML ×0.952, DV ×0.885 scaling. The interactive plane, position fields and depths use this frame. |
| Allen flat-skull | Bregma, mm | Same lab planner’s Allen option, with 5° pitch and DV ×0.9434. Both bregma frames increase anteriorly, to the animal’s right and ventrally. |
| Allen original CCFv3 | Native atlas origin, µm | Axes increase posteriorly, to the right and ventrally. Allen’s source arrays use AP / DV / ML order. Bregma is [5400, 440, 5700] µm in that source order. |

Brain-surface position and live-brain coordinates are atlas estimates. The two bregma frames use the same point in the volume.

Saved lab plans are local to the current browser. A JSON export preserves editable trajectories and provenance for transfer or backup. CSV exports contain the numerical coordinates. Save PNG exports the planned coronal section with both lab frames and native CCF. Save snapshot downloads the selected experiment’s green tracer image.

## Atlas and experimental records

- Anatomy uses the Allen 2017 CCFv3 annotated mouse brain volume, sampled from the 25 µm reference on a 50 µm grid. The annotation and the structure graph come from the Allen Institute for Brain Science.
- The Allen Mouse Brain Connectivity Atlas API returned 2,992 experiments on December 4, 2026. They cover 218 primary structures and 312 across primary and associated injection sites. All experiments have specimen-level stereotaxic records, with 4,059 original coordinate entries across four landmark conventions. The CSV preserves the original injection group and coordinate row IDs. Each displayed specimen row links to its source coordinate record. All 4,059 rows and 2,992 registered CCF points were cross-checked against the two archived Allen API responses.
- The catalogue includes 77 retina-primary experiments and one registered site outside labelled tissue on the sampled grid. They can be inspected as references. The planner enables target placement for the 2,914 intracranial registered sites in labelled tissue.
- Original Allen settings, registered CCF site coordinates in µm, and calculated lab estimates in mm are displayed separately. Allen’s recorded settings retain their own landmark and angle, including settings outside the planner’s tilt range.
- Specimen settings retain their recorded origin. Allen’s brain-injection protocol measures depth from the local brain surface. The Qiu and flat-skull estimates of the image-registered site express DV relative to bregma. For a single vertical bregma record with a matching primary site, the panel shows the AP offset from the Qiu estimate. Registration and source metadata alone cannot establish what happened in an individual procedure.
- Moving the target updates the adjacent image and reference settings. Exact structure matches take priority, followed by subdivisions or a labelled parent where available. Within a group, primary injections come first, ordered by distance to the target after accounting for hemisphere. The specimen image and its reported coordinates keep Allen’s original laterality.
- The bundled experimental images come from the nearest SectionImage mapped by Allen’s reference-to-image service (ReferenceSpace 9). The image service applies each experiment’s green_lower / green_upper display range. The snapshots retain only the tracer channel, downsampled to at most 500 × 420 pixels and encoded as 64 green levels in lossless WebP. The image shows local expression and any labelled projections in that section. Atlas site places a marker on the anatomical atlas. Full section opens a higher-resolution tracer-channel image from Allen.

## Primary sources

[Allen connectivity API and coordinate system](https://brain-map.org/support/documentation/api-allen-brain-connectivity-atlas) · [CCFv3 annotation](https://download.alleninstitute.org/informatics-archive/current-release/mouse_ccf/annotation/ccf_2017/) · [Mouse structure ontology](https://api.brain-map.org/api/v2/structure_graph_download/1.json) · [Allen image channels and display ranges](https://brain-map.org/support/documentation/reference-data---mouse-connectivity) · [Qiu in-vivo alignment](https://virtualbrainlab.org/pinpoint/in_vivo_alignment.html) · [Allen’s explanation of stereotaxic landmarks and registration](https://community.brain-map.org/t/entorhinal-stereotactic-coordinate-mismatch/4281/4)

The catalogue uses the RMA ApiConnectivity model. The original settings use SectionDataSet → specimen → stereotaxic_injections → stereotaxic_injection_coordinates, joined to the catalogue by SectionDataSet ID. Each mapped section ID and source experiment URL are included in data/allen-injection-coordinates.csv.

Raw ApiConnectivity response SHA-256: `13f06563d88eee118d5f5a4ed170972bd845c3b55c4c2f07627610410b70c56a`.
Raw specimen settings response including original structure acronyms SHA-256: `7a190c299e8152f899c080ecc9df87bdba3bbaca854e0d66f28c18ff361edb5c`.
