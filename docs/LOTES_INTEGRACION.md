# Lotes de integración · 13 de diciembre de 2026

[Consultar primero el orden funcional](PENDIENTES_INTEGRACION.md#orden-funcional) · [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) REQ-001 a REQ-004

El identificador usa los primeros ocho caracteres del SHA completo. Las áreas son estimaciones por ruta. La columna de equivalencia marca candidatos según `git cherry` sin fusiones ni parches exclusivos. Los archivos se cuentan desde la base común. Confirmar la spec funcional antes de modificar código.

## P0

| ID | SHA de partida | Archivos | Áreas | Equivalencia posible | Spec de integración | Estado |
| --- | --- | ---: | --- | --- | --- | --- |
| INT-80b2e929 | `80b2e9294b4a7c166cf2e0eae59f41fac7941c5a` | 2 | instalador, CI | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-97cbca2f | `97cbca2f6476149cb32f5271193d2f2885c9bea2` | 2 | datos, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-9c52d067 | `9c52d067d93beaa9932e3aa91d004e64bdfea384` | 2 | otros | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-9336719d | `9336719df8f32b9154d1061587ae955e43b7e884` | 3 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-5c79d9d8 | `5c79d9d8666fa1f551c2f142fc56bedac3f3fb33` | 7 | OMR, datos | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-cb254029 | `cb25402919bd5b2f9bb95e35b6a346890bcc2c4d` | 7 | OMR, datos | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-09d38ea8 | `09d38ea84e1927bda5ad7e37618b9a8ac2aa647a` | 12 | OMR | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-564f00a0 | `564f00a0563bed5f253cf0fab378e9ebe312dd38` | 12 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-a2133b2b | `a2133b2b87732d2df2a329c5d26da94b000aa9d0` | 13 | OMR, datos, CI, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-ffa6226f | `ffa6226f5f664cc5e379b988eac9489a4b7e5635` | 25 | OMR, instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-29d9b2a1 | `29d9b2a1a0e4c1696865f05ae42040bfcf9aca07` | 28 | instalador, CI, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-b879d8c5 | `b879d8c57984f172ecadae04bb513b539045cf41` | 29 | OMR, instalador, CI, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-7f8eba21 | `7f8eba2127edf93f934b8a03a880701a7c42e031` | 51 | OMR, instalador, datos, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-4b716dc7 | `4b716dc7b8ff989ad2811a6510a0993ec93ef4f2` | 55 | instalador, datos, dependencias, interfaz | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-32b205d7 | `32b205d7837a3717aaeb32d6dca5d15a869584ef` | 81 | OMR, instalador, datos, CI, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-27e87634 | `27e8763465cedc9c34d94005317c5e6380cadaec` | 106 | OMR, instalador, datos, CI, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-0dcdba60 | `0dcdba609e212cdd63ed885d8b23272cb29c6c2c` | 108 | OMR, datos, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-a0045f51 | `a0045f51dce76c8988ffae7f89fe4d2d4a5acb22` | 108 | OMR, datos, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-f9cab9ae | `f9cab9aefd863bd970fdc15726577186226f9999` | 116 | instalador, datos, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-c38e1eac | `c38e1eac2be12d0d87ad6d977c2df29472c740a8` | 225 | OMR, instalador, datos, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |

## P1

| ID | SHA de partida | Archivos | Áreas | Equivalencia posible | Spec de integración | Estado |
| --- | --- | ---: | --- | --- | --- | --- |
| INT-40ab2164 | `40ab2164b89cba55df554cbf6e5ae84ce9af5754` | 1 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-59193c24 | `59193c248cdffbffec133b663f8d698ad65da506` | 1 | otros | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-5a2bd3f8 | `5a2bd3f8838bff8ed7ae0b444d8cc513f96863fa` | 1 | interfaz | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-7f1d023b | `7f1d023b94764cb2195d9cd05212dde02e677867` | 1 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-b3853f3d | `b3853f3d1e8c07a14cf0192c26e509828ddda15d` | 1 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-ddd0ff26 | `ddd0ff26e614f09a37f3756ab76ca1bf07db1742` | 1 | otros | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-1e288698 | `1e2886980a91b370b99b3d37affa24ef5d40f522` | 2 | dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-2a4443c7 | `2a4443c70864461a15618cf02ad33e093cda8bb0` | 2 | OMR, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-34e059c6 | `34e059c6bd701e79ec03cd8d7080f5cb489af512` | 2 | CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-3fbc68fa | `3fbc68fafcdec83d3bff3b4a8e2ec26d0751d62e` | 2 | otros | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-5a814ffb | `5a814ffbc7a220f6d2364916e816230d638b7a15` | 2 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-7b5219c8 | `7b5219c8fd996c7f87fa2e98eb8ba71d6133502d` | 2 | otros | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-d691b226 | `d691b226b5ee086413f91628ddebe48698a96cf9` | 2 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-e6a66abd | `e6a66abd5f7507e39d94c15bbbd41ac14d039c51` | 2 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-edb7fdcc | `edb7fdcc2b1893d6a9592ae886384321d6fb398b` | 2 | OMR, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-18e884c4 | `18e884c4ad22d2f1615645d524880eaff17f7585` | 3 | dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-2d519675 | `2d5196753119d91d524107a3d6b5ba67939c5c7e` | 3 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-5f73a8fb | `5f73a8fbf409b7dfd60fbe3ba8b3d67156920e16` | 3 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-689cf0f1 | `689cf0f143df9c59873221b30686c340e9450688` | 3 | CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-7bf4f29c | `7bf4f29cccd487f10a3123fee28330e4d13cfe1d` | 3 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-7f87544e | `7f87544e6199090da30b04359d917f8d5876f0e8` | 3 | OMR | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-88dde56c | `88dde56c28ab3bffa88ee4ad7ff9124c2e05e259` | 3 | instalador, CI | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-8e13f782 | `8e13f78223cbf151d215f0b9f67643f05a669f86` | 3 | otros | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-925ca910 | `925ca910e91964a49e8fb0b1606983046fb673a1` | 3 | OMR, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-9556d4ba | `9556d4ba94c6ddfb2e5b26c980a24d2afc6db750` | 3 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-a18a0441 | `a18a04415732e1028bd7f4d25821993676872894` | 3 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-a2181e7e | `a2181e7efbd6d66a3bc5e942d77fdbf5c0facb3b` | 3 | OMR, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-ae54ce35 | `ae54ce35d5505b2fcbf1be9128612bc7c7076800` | 3 | instalador, datos, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-c9db906b | `c9db906b97961f7ad73241999da30a4bbe49a7c2` | 3 | interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-ee479733 | `ee479733ecd7d8522149e89c6a92f397e1779130` | 3 | instalador, CI | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-f00147a4 | `f00147a4575b75286bb89e3c2225927b351dbabb` | 3 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-f32c9030 | `f32c90304f009ff8d8e696b67a5d956def33330d` | 3 | OMR, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-01471fb5 | `01471fb5c8aac364184ec2c989b25c2ac113c281` | 4 | interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-0e3eb52e | `0e3eb52e84e7c3668dd28cad943a7fe942ccbf4f` | 4 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-29104801 | `291048014a2f23ce7acc11eca3a0d36c4139d786` | 4 | CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-3659d45f | `3659d45f7c9b952a93c605b8c93fb17a10debef5` | 4 | instalador, dependencias | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-55394f5a | `55394f5a76552b6f27c990983982b97ac9275946` | 4 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-dc6c7897 | `dc6c7897f89a22d640f269abf71283096b1da028` | 4 | instalador, CI | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-e36ec5ad | `e36ec5adeeb450baf4f96da2c9e0521aa43f79bf` | 4 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-fb8df0f5 | `fb8df0f56843b8e97afe937751f9c3d178e7f31b` | 4 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-0ab7f75e | `0ab7f75e27653c9aea1d0dcd42ec9e29af46dfc3` | 5 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-0e233a54 | `0e233a54a0bbea6597d5a5f921e2f35c2b039198` | 5 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-2e8bd1b5 | `2e8bd1b5a1d044a71c1fabef9c3102487a3803ce` | 5 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-3b977c6f | `3b977c6f68b46ea897bf3660ee4d9b31d1196e32` | 5 | otros | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-4b65dcce | `4b65dcce1fcb6be8635b98989d23c3afd3df803c` | 5 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-50c32c0d | `50c32c0d09cd21863eb7cf0e0f84c10181856c32` | 5 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-53898488 | `53898488ba54077755b0d8ead288dfc0c0179ba7` | 5 | CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-5fd3b36e | `5fd3b36eba51e9c99c0402a767712d621bd4269e` | 5 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-635869b9 | `635869b9603b5f7d259d7f7bc968f7e0dc2364aa` | 5 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-6de193e4 | `6de193e4f3165e7b3cc617b3066dc56879e89cf2` | 5 | instalador, CI | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-9b03fb79 | `9b03fb79e5806ad7bdcbfcbdc5cf76672ef019c9` | 5 | OMR | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-9e82434b | `9e82434b2ee98c5e282fc5a17d4f9c6d40fca1ea` | 5 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-a7618242 | `a76182422fa159e2cd2976098f7976cf56c7e05c` | 5 | otros | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-aac46ad4 | `aac46ad4c40d0c06765cc8a589fae8cbaa9c7edb` | 5 | instalador, datos | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-ba1f1be2 | `ba1f1be20910de4d7b4b310433fa3a555f3e1ea3` | 5 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-ba9e8ffb | `ba9e8ffb01ea1e8e2c5fd6eb9d31c45b0fe9249f` | 5 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-bb62d6ae | `bb62d6aeb4d9851b751929f6fca07508ae4b862d` | 5 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-ca0cce6a | `ca0cce6a0f1b00cf366941684770466dca61c3d2` | 5 | OMR, CI, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-cc40f888 | `cc40f888697aeda98a24e1a7b94029dec1a3f866` | 5 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-e99b8abc | `e99b8abcc50a9a4e99dbce0571cdf6ebc634f3b7` | 5 | instalador, CI | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |

## P2

| ID | SHA de partida | Archivos | Áreas | Equivalencia posible | Spec de integración | Estado |
| --- | --- | ---: | --- | --- | --- | --- |
| INT-1a0677ff | `1a0677ff98901450baef20345dd6c2b8c2580f11` | 6 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-1c777886 | `1c7778863c5eb27ac5c067a9c5a45eb03ed509e9` | 6 | CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-5cca5310 | `5cca531031f6ac3ef90e18a6b9b7948b0c4b7492` | 6 | OMR, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-6097ebf4 | `6097ebf477d5d3e17af37e3d922ad83d4ab3dbdf` | 6 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-89ffd551 | `89ffd55170225f17a1352ca96bcc99535f7edde1` | 6 | datos, dependencias | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-8ec9abad | `8ec9abade76c0a68741c589be19e60581960457c` | 6 | instalador | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-96df6fe3 | `96df6fe36542a769f3c8f2cb19b59155cacafb93` | 6 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-a754510c | `a754510cd260c777ba62e487c70b8f9cb1dbe8da` | 6 | OMR | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-c13fcd14 | `c13fcd148a72ed770832693c7bab9eb709036395` | 6 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-eb586ff2 | `eb586ff26dc599df8e1c5dcf7c4e28dffd066037` | 6 | OMR | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-1fa29713 | `1fa29713ad72ef5187367419c3f15bffeffb7881` | 7 | OMR, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-37021599 | `37021599115b1da3c1dac92ee6e0ca65206c1ebb` | 7 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-bc064c4a | `bc064c4ac880896340e8a2fcfc88af586adea403` | 7 | instalador, datos, CI | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-0389f8a2 | `0389f8a213cfb7a9c157c49587ef63911a833dee` | 8 | OMR | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-78abbedd | `78abbeddd20a8e4cdfb2d2a49685d1e9eece4529` | 8 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-c33dcf8b | `c33dcf8b38fd44d6fc9381132ac483fd8e3488e2` | 9 | CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-3b4e03b2 | `3b4e03b21e630f5101c8951a7c46ece5a8f3e5b2` | 10 | instalador, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-5a3a04ef | `5a3a04efa4db9b320a7fbd12f0d9b07e305e92f0` | 10 | interfaz | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-931baf61 | `931baf613364e9feec3cee3f95bba2076b5f8271` | 10 | CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-b7f08911 | `b7f08911464b8413d3f7a1d18b36f6a6283acbe7` | 10 | CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-cae99c82 | `cae99c821fc18a958c3e7125f1fa2a7c7f5364f6` | 10 | interfaz | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-d0391e3b | `d0391e3b55b888b1fe8d306313aa9d1a490baa95` | 10 | OMR | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-5b184c54 | `5b184c54794e69cb0b5f663ad0ad2dc24cb01a77` | 11 | instalador, datos, CI, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-6891c883 | `6891c883e5c0f3d84574f165fac4d41d2a344edb` | 11 | interfaz | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-c0d0908f | `c0d0908ff070290e88e09407d2714c1adfe6bd66` | 11 | instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-45f3baaf | `45f3baafecb26cd437109cc922e05d26d4741d2d` | 12 | instalador, datos, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-296d74b9 | `296d74b97c66d65260993662496975430263084c` | 13 | OMR, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-fedb7232 | `fedb723203fa3434873fcfeddece4aaf8359c89c` | 13 | OMR, instalador | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-928f4c3d | `928f4c3d7a14b2aa559c746f7a615734a4cecea0` | 14 | OMR, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-0c26a1c7 | `0c26a1c758f9672b5babcc8bd3aa7ebb0851e747` | 15 | OMR, instalador, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-370146f9 | `370146f9ce1871f701724d6beac2ed3a75701d76` | 18 | instalador, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-d961f173 | `d961f173c0333d31b89ef80c3a71e58ac33510d8` | 18 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-092033fe | `092033fe23371d87724ed32259270ff2350da346` | 22 | instalador, datos, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-0bd660cf | `0bd660cfd0f57b4e4b76f99b046a3e452e9bb43e` | 23 | OMR, instalador, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-3d86eb27 | `3d86eb27ec94dcf2dd83548ca0351c95a855fac0` | 30 | instalador, CI | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-6f30b408 | `6f30b408499f6c79a8ee93620d0db3d6a372d8f3` | 32 | instalador, datos, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-88bcee00 | `88bcee003b5a304b305832fe31409619cff69c30` | 36 | instalador, datos, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-b9aa5fe9 | `b9aa5fe9b43fabb142422caf3089df6face7a07d` | 50 | instalador, datos, CI, dependencias, interfaz | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |

## P3

| ID | SHA de partida | Archivos | Áreas | Equivalencia posible | Spec de integración | Estado |
| --- | --- | ---: | --- | --- | --- | --- |
| INT-93efcf44 | `93efcf44993c4fc65f8d83619d69cb4a8abf8b2f` | 53 | OMR, instalador, datos, CI, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-a4e6665b | `a4e6665b539b937fad9d68a1b22845e256cf9b26` | 53 | OMR, instalador, datos, CI, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-c8783b44 | `c8783b44abf8a0b52ca4cc960151f9b1ef59b44f` | 53 | OMR, instalador, datos, CI, dependencias | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-f2777f1f | `f2777f1f106726e9ed9f21b550938951c6932d82` | 53 | OMR, instalador, datos, CI, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-61605ccb | `61605ccbf2ef24d90358920199b891a13be5645b` | 56 | instalador, datos, CI, dependencias, interfaz | sí | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
| INT-7eb381e7 | `7eb381e7df6f140033b986cff6430ca909bfd2fe` | 95 | OMR, instalador, datos, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | pendiente |
| INT-dc87e67c | `dc87e67c1a985d5f312ee625d1d695c492c02dc4` | 116 | instalador, datos, dependencias, interfaz | sin determinar | [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) | pendiente |
